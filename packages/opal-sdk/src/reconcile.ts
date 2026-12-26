/**
 * Auditor Portal & X-Ray Ledger Reconciliation Engine.
 *
 * Joins three independent on-chain event streams directly from Stellar Testnet RPC
 * (zero backend database!) and decrypts confidential payroll amounts client-side
 * using only the read-only Auditor View Key (`auditorSk`):
 *   1. Inbound CAP-84 `W...` muxed SAC deposits (raw wallet + hosted checkout)
 *   2. Proofless `OpalTreasuryVault` lump-sum `PayrollShielded` batches
 *   3. `ConfidentialToken` opaque transfers & withdrawals (Pedersen commitments +
 *      dual-auditor ciphertexts -> decrypted plaintext amounts & post-balances)
 */
import { auditTransfer, auditWithdraw } from "./confidential-core/auditor/decrypt.js";
import { ChainClient } from "./confidential-core/chain/client.js";
import {
  fetchEvents,
  resolveSafeStartLedger,
  type ConfidentialEvent,
  type SafeStartLedgerResult,
  type TransferEvent,
  type WithdrawEvent,
} from "./confidential-core/chain/events.js";
import { pointToBytes } from "./confidential-core/crypto/grumpkin.js";
import { FP_MODULUS } from "./confidential-core/crypto/constants.js";
import { toHex32 } from "./confidential-core/crypto/field.js";
import { formatUsdc } from "./config.js";
import { fetchMuxedDeposits, type MuxedDepositEvent } from "./muxed.js";
import type {
  OpalVaultClient,
  VaultInvoiceCreatedEvent,
  VaultInvoicePaidEvent,
  VaultShieldEvent,
  VaultStats,
} from "./vault.js";

export interface XRayPayrollEntry {
  txHash: string;
  ledger: number;
  cursor: string;
  /** Monotonic position in the RPC-ordered confidential event stream for exact same-ledger ordering. */
  eventOrder?: number;
  type: "transfer" | "withdraw";
  from: string;
  to: string;
  publicView: {
    ephemeralKeyHex: string;
    saltHex: string;
    encryptedAmountHex: string;
    auditorCipherHex: string;
    amountVisibleOnChain: boolean;
    /** Populated only for `withdraw` events, whose unshielded amount is public on-chain. */
    publicAmount?: bigint;
  };
  /** Decrypted representation (only populated when a valid Auditor View Key is loaded). */
  auditorView?: {
    amount: bigint;
    senderPostBalance: bigint;
    channelsAgree: boolean;
  };
  /** Original typed event so employees can generate ZK Proof-of-Income receipts. */
  rawEvent: TransferEvent | WithdrawEvent;
}

export interface AccountingConservation {
  /** On-chain confidential treasury address configured on `OpalTreasuryVault`. */
  treasuryAddress: string;
  /** `totalInboundMuxed - (liveBalance + totalShielded + totalPublicWithdrawn)` (0n = exact). */
  publicVaultVariance: bigint;
  publicVaultBalanced: boolean;
  /** Sum of decrypted payroll transfers sent by `treasuryAddress`. */
  companyPayrollDisbursed: bigint;
  /** Sum of withdrawals executed directly by `treasuryAddress` (usually 0n). */
  companyWithdrawals: bigint;
  /** Unspent shielded payroll balance reconstructed strictly from Auditor-decrypted checkpoint + subsequent deposits. */
  auditorUnspentPayrollPool: bigint;
  /** `totalShielded - (companyPayrollDisbursed + companyWithdrawals + auditorUnspentPayrollPool)` (0n = exact). */
  payrollPoolVariance: bigint;
  payrollPoolBalanced: boolean;
}

export interface ReconciliationReport {
  generatedAtIso: string;
  /** Soroban RPC ~7-day event retention window metadata (never throws on aged startLedger). */
  eventWindow?: SafeStartLedgerResult;
  /** On-chain confidential treasury account configured on OpalTreasuryVault. */
  treasuryAddress?: string;
  /** Public `deposit` events targeting `treasuryAddress` (used for independent Auditor conservation checks). */
  treasuryDeposits?: Array<{
    ledger: number;
    cursor?: string;
    eventOrder?: number;
    amount: bigint;
    txHash: string;
  }>;
  vaultStats: VaultStats;
  inboundMuxedDeposits: MuxedDepositEvent[];
  shieldBatches: VaultShieldEvent[];
  /** Exposed so callers (e.g., browser runtime) do not have to re-query vault events a second time. */
  vaultEvents: {
    created: VaultInvoiceCreatedEvent[];
    paid: VaultInvoicePaidEvent[];
    shielded: VaultShieldEvent[];
  };
  payrollEntries: XRayPayrollEntry[];
  conservation?: AccountingConservation;
  totals: {
    totalInboundMuxed: bigint;
    totalShielded: bigint;
    totalDecryptedPayrollOut: bigint;
    totalDecryptedWithdrawals: bigint;
    unshieldedVaultBalance: bigint;
    auditorUnlocked: boolean;
    allChannelsVerified: boolean;
  };
}

function bytesToHex(b: Uint8Array): string {
  return Array.from(b)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}

// Immutable on-chain events decrypt identically for a given (cursor, auditorSk);
// caching prevents redundant Grumpkin scalar multiplications when toggling views.
// ponytail: bounded to 512 entries in-memory; sufficient for browser sessions.
const auditDecryptCache = new Map<
  string,
  { amount: bigint; senderPostBalance: bigint; channelsAgree: boolean }
>();

/**
 * Pure in-memory Grumpkin decryption toggle (< 50ms cold, < 1ms cached, zero RPC):
 * applies or clears a read-only Auditor View Key across an already-fetched
 * `ReconciliationReport` so switching between Public and Accountant views is instant.
 */
export function applyAuditorKeyToReport(
  report: ReconciliationReport,
  auditorSk?: bigint,
): ReconciliationReport {
  if (auditorSk !== undefined && (auditorSk <= 0n || auditorSk >= FP_MODULUS)) {
    throw new Error("Auditor View Key scalar out of Grumpkin field range");
  }
  let totalDecryptedPayrollOut = 0n;
  let totalDecryptedWithdrawals = 0n;
  let allChannelsVerified = true;
  const keyTag = auditorSk !== undefined ? auditorSk.toString(16) : "";

  const payrollEntries: XRayPayrollEntry[] = report.payrollEntries.map((entry) => {
    if (auditorSk === undefined) {
      return { ...entry, auditorView: undefined };
    }
    const cacheKey = `${entry.cursor}:${keyTag}`;
    let decoded = auditDecryptCache.get(cacheKey);
    if (!decoded) {
      if (entry.rawEvent.type === "transfer") {
        const dec = auditTransfer(auditorSk, entry.rawEvent);
        decoded = {
          amount: dec.amount,
          senderPostBalance: dec.senderBalance,
          channelsAgree: dec.channelsAgree,
        };
      } else {
        const dec = auditWithdraw(auditorSk, entry.rawEvent);
        decoded = {
          amount: entry.rawEvent.amount,
          senderPostBalance: dec.senderBalance,
          channelsAgree: true,
        };
      }
      if (auditDecryptCache.size > 512) auditDecryptCache.clear();
      auditDecryptCache.set(cacheKey, decoded);
    }

    if (entry.rawEvent.type === "transfer") {
      if (!decoded.channelsAgree) allChannelsVerified = false;
      totalDecryptedPayrollOut += decoded.amount;
    } else {
      totalDecryptedWithdrawals += decoded.amount;
    }
    return {
      ...entry,
      auditorView: decoded,
    };
  });

  const treasuryAddress =
    report.treasuryAddress ??
    report.shieldBatches[0]?.treasury ??
    payrollEntries.find((e) => e.type === "transfer")?.from ??
    "";

  const publicAccounted =
    report.vaultStats.liveBalance +
    report.vaultStats.totalShielded +
    report.vaultStats.totalPublicWithdrawn;
  const publicVaultVariance = report.totals.totalInboundMuxed - publicAccounted;

  let companyPayrollDisbursed = 0n;
  let companyWithdrawals = 0n;
  let lastTreasuryCheckpointLedger = -1;
  let lastTreasuryCheckpointOrder = -1;
  let lastTreasuryCheckpointCursor = "";
  let lastTreasuryCheckpointBalance = 0n;
  let sawTreasuryCheckpoint = false;

  if (auditorSk !== undefined && treasuryAddress) {
    for (const entry of payrollEntries) {
      if (entry.from !== treasuryAddress || !entry.auditorView) continue;
      if (entry.type === "transfer") {
        companyPayrollDisbursed += entry.auditorView.amount;
      } else {
        companyWithdrawals += entry.auditorView.amount;
      }
      const order = entry.eventOrder ?? -1;
      const isNewer =
        entry.ledger > lastTreasuryCheckpointLedger ||
        (entry.ledger === lastTreasuryCheckpointLedger &&
          (order >= 0 && lastTreasuryCheckpointOrder >= 0
            ? order >= lastTreasuryCheckpointOrder
            : entry.cursor >= lastTreasuryCheckpointCursor));
      if (isNewer) {
        lastTreasuryCheckpointLedger = entry.ledger;
        lastTreasuryCheckpointOrder = order;
        lastTreasuryCheckpointCursor = entry.cursor;
        lastTreasuryCheckpointBalance = entry.auditorView.senderPostBalance;
        sawTreasuryCheckpoint = true;
      }
    }
  }

  // Any public shield deposits arriving AFTER the last treasury transfer/withdraw (including
  // later within the exact same ledger via RPC stream `eventOrder`) sit in the receiving/spendable
  // pool on top of the last decrypted post-balance.
  const depositsAfterCheckpoint = (report.treasuryDeposits ?? [])
    .filter((d) => {
      if (!sawTreasuryCheckpoint) return true;
      if (d.ledger > lastTreasuryCheckpointLedger) return true;
      if (d.ledger === lastTreasuryCheckpointLedger) {
        if (d.eventOrder !== undefined && lastTreasuryCheckpointOrder >= 0) {
          return d.eventOrder > lastTreasuryCheckpointOrder;
        }
        if (d.cursor && lastTreasuryCheckpointCursor) {
          return d.cursor > lastTreasuryCheckpointCursor;
        }
      }
      return false;
    })
    .reduce((acc, d) => acc + d.amount, 0n);

  const auditorUnspentPayrollPool =
    auditorSk !== undefined
      ? sawTreasuryCheckpoint
        ? lastTreasuryCheckpointBalance + depositsAfterCheckpoint
        : report.vaultStats.totalShielded
      : 0n;

  const payrollPoolVariance =
    auditorSk !== undefined
      ? report.vaultStats.totalShielded -
        (companyPayrollDisbursed + companyWithdrawals + auditorUnspentPayrollPool)
      : 0n;

  const conservation: AccountingConservation = {
    treasuryAddress,
    publicVaultVariance,
    publicVaultBalanced: publicVaultVariance === 0n,
    companyPayrollDisbursed,
    companyWithdrawals,
    auditorUnspentPayrollPool,
    payrollPoolVariance,
    payrollPoolBalanced: auditorSk !== undefined && payrollPoolVariance === 0n && allChannelsVerified,
  };

  return {
    ...report,
    payrollEntries,
    conservation,
    totals: {
      ...report.totals,
      totalDecryptedPayrollOut,
      totalDecryptedWithdrawals,
      auditorUnlocked: auditorSk !== undefined,
      allChannelsVerified,
    },
  };
}

export async function buildReconciliationReport(params: {
  vaultClient: OpalVaultClient;
  chainClient: ChainClient;
  startLedger: number;
  /** Optional read-only Grumpkin Auditor View Key (`bigint`). When omitted, returns public X-Ray view only. */
  auditorSk?: bigint;
}): Promise<ReconciliationReport> {
  const { vaultClient, chainClient, startLedger, auditorSk } = params;

  const eventWindow = await resolveSafeStartLedger(vaultClient.transport.server, startLedger);
  const effectiveStart = eventWindow.effectiveStartLedger;

  const [vaultConfig, vaultStats, inboundMuxedDeposits, vaultEvents, confRes] = await Promise.all([
    vaultClient.getConfig(),
    vaultClient.getStats(),
    fetchMuxedDeposits(vaultClient.transport.server, {
      underlyingSac: vaultClient.underlyingSac,
      vaultContractId: vaultClient.vaultId,
      startLedger: effectiveStart,
    }),
    vaultClient.fetchVaultEvents(effectiveStart),
    fetchEvents(chainClient, { startLedger: effectiveStart }),
  ]);

  const baseEntries: XRayPayrollEntry[] = [];
  const treasuryDeposits: Array<{
    ledger: number;
    cursor?: string;
    eventOrder?: number;
    amount: bigint;
    txHash: string;
  }> = [];

  for (let eventOrder = 0; eventOrder < confRes.events.length; eventOrder++) {
    const ev = confRes.events[eventOrder] as ConfidentialEvent;
    if (ev.type === "deposit" && ev.to === vaultConfig.treasury) {
      treasuryDeposits.push({
        ledger: ev.ledger,
        cursor: ev.cursor,
        eventOrder,
        amount: ev.amount,
        txHash: ev.txHash,
      });
    } else if (ev.type === "transfer") {
      baseEntries.push({
        txHash: ev.txHash,
        ledger: ev.ledger,
        cursor: ev.cursor,
        eventOrder,
        type: "transfer",
        from: ev.from,
        to: ev.to,
        publicView: {
          ephemeralKeyHex: "0x" + bytesToHex(pointToBytes(ev.rE)),
          saltHex: toHex32(ev.sigma),
          encryptedAmountHex: toHex32(ev.vTilde),
          auditorCipherHex: toHex32(ev.vAudS),
          amountVisibleOnChain: false,
        },
        rawEvent: ev,
      });
    } else if (ev.type === "withdraw") {
      baseEntries.push({
        txHash: ev.txHash,
        ledger: ev.ledger,
        cursor: ev.cursor,
        eventOrder,
        type: "withdraw",
        from: ev.from,
        to: ev.to,
        publicView: {
          ephemeralKeyHex: "0x" + bytesToHex(pointToBytes(ev.rE)),
          saltHex: toHex32(ev.sigma),
          encryptedAmountHex: toHex32(ev.bTilde),
          auditorCipherHex: toHex32(ev.bAudS),
          amountVisibleOnChain: true,
          publicAmount: ev.amount,
        },
        rawEvent: ev,
      });
    }
  }

  const totalInboundMuxed = inboundMuxedDeposits.reduce((acc, d) => acc + d.amount, 0n);

  const baseReport: ReconciliationReport = {
    generatedAtIso: new Date().toISOString(),
    eventWindow,
    treasuryAddress: vaultConfig.treasury,
    treasuryDeposits,
    vaultStats,
    inboundMuxedDeposits,
    shieldBatches: vaultEvents.shielded,
    vaultEvents,
    payrollEntries: baseEntries,
    totals: {
      totalInboundMuxed,
      totalShielded: vaultStats.totalShielded,
      totalDecryptedPayrollOut: 0n,
      totalDecryptedWithdrawals: 0n,
      unshieldedVaultBalance: vaultStats.liveBalance,
      auditorUnlocked: false,
      allChannelsVerified: true,
    },
  };

  return applyAuditorKeyToReport(baseReport, auditorSk);
}

/** Exports a clean accounting CSV covering inbound muxed invoices, shields, and decrypted payroll. */
export function exportAuditCsv(
  report: ReconciliationReport,
  addressLabels: Record<string, string> = {},
): string {
  const label = (addr: string) => addressLabels[addr] ?? `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  const rows: string[][] = [
    ["Category", "Ledger", "TxHash", "From", "To/Reference", "AmountUSDC", "PrivacyStatus", "Verified"],
  ];

  for (const d of report.inboundMuxedDeposits) {
    rows.push([
      "INBOUND_INVOICE",
      String(d.ledger),
      d.txHash,
      label(d.from),
      `Invoice #${d.invoiceId.toString()}`,
      formatUsdc(d.amount),
      "PUBLIC_MUXED_W_ADDRESS",
      "ON_CHAIN_SAC",
    ]);
  }
  for (const s of report.shieldBatches) {
    rows.push([
      "LUMP_SUM_SHIELD",
      String(s.ledger),
      s.txHash,
      "OpalTreasuryVault",
      `Batch #${s.batchId.toString()} (Invoices: ${s.invoiceIds.join(";")})`,
      formatUsdc(s.amount),
      "PROOFLESS_DEPOSIT",
      "ON_CHAIN_VAULT",
    ]);
  }
  for (const p of report.payrollEntries) {
    rows.push([
      p.type === "transfer" ? "CONFIDENTIAL_PAYOUT" : "CONFIDENTIAL_WITHDRAW",
      String(p.ledger),
      p.txHash,
      label(p.from),
      label(p.to),
      p.auditorView
        ? formatUsdc(p.auditorView.amount)
        : p.publicView.publicAmount !== undefined
          ? formatUsdc(p.publicView.publicAmount)
          : "ENCRYPTED",
      p.type === "transfer" ? "ULTRAHONK_PEDERSEN" : "PUBLIC_UNSHIELD",
      p.auditorView
        ? p.auditorView.channelsAgree
          ? "DUAL_CHANNEL_VERIFIED"
          : "MISMATCH"
        : p.type === "withdraw"
          ? "ON_CHAIN_PUBLIC"
          : "LOCKED",
    ]);
  }
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = String(c);
          // Neutralize OWASP CSV formula injection (`=`, `+`, `-`, `@`, tab, CR, LF, or leading-space formula)
          // while keeping genuine negative currency values like `-$1,234.56`.
          const startsFormula = /^[=+\-@\t\r\n]/.test(s) || /^[=+\-@]/.test(s.trimStart());
          const isNegativeCurrency = /^-\$[\d,]+(\.\d+)?$/.test(s);
          const safe = startsFormula && !isNegativeCurrency ? `'${s}` : s;
          return `"${safe.replace(/"/g, '""')}"`;
        })
        .join(","),
    )
    .join("\n");
}
