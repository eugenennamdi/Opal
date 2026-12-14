/**
 * Auditor Portal & X-Ray Ledger Reconciliation Engine.
 *
 * Joins three independent on-chain event streams directly from Stellar Testnet RPC
 * (zero backend database!) and decrypts confidential payroll amounts client-side
 * using only the read-only Auditor View Key (`auditorSk`):
 *   1. Inbound CAP-84 `W...` muxed SAC deposits (raw wallet + hosted checkout)
 *   2. Proofless `VireTreasuryVault` lump-sum `PayrollShielded` batches
 *   3. `ConfidentialToken` opaque transfers & withdrawals (Pedersen commitments +
 *      dual-auditor ciphertexts -> decrypted plaintext amounts & post-balances)
 */
import { auditTransfer, auditWithdraw } from "./confidential-core/auditor/decrypt.js";
import { ChainClient } from "./confidential-core/chain/client.js";
import {
  fetchEvents,
  type ConfidentialEvent,
  type TransferEvent,
  type WithdrawEvent,
} from "./confidential-core/chain/events.js";
import { pointToBytes } from "./confidential-core/crypto/grumpkin.js";
import { toHex32 } from "./confidential-core/crypto/field.js";
import { formatUsdc } from "./config.js";
import { fetchMuxedDeposits, type MuxedDepositEvent } from "./muxed.js";
import type { VireVaultClient, VaultShieldEvent, VaultStats } from "./vault.js";

export interface XRayPayrollEntry {
  txHash: string;
  ledger: number;
  cursor: string;
  type: "transfer" | "withdraw";
  from: string;
  to: string;
    publicView: {
      ephemeralKeyHex: string;
      saltHex: string;
      encryptedAmountHex: string;
      auditorCipherHex: string;
      amountVisibleOnChain: boolean;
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

export interface ReconciliationReport {
  generatedAtIso: string;
  vaultStats: VaultStats;
  inboundMuxedDeposits: MuxedDepositEvent[];
  shieldBatches: VaultShieldEvent[];
  payrollEntries: XRayPayrollEntry[];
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

export async function buildReconciliationReport(params: {
  vaultClient: VireVaultClient;
  chainClient: ChainClient;
  startLedger: number;
  /** Optional read-only Grumpkin Auditor View Key (`bigint`). When omitted, returns public X-Ray view only. */
  auditorSk?: bigint;
}): Promise<ReconciliationReport> {
  const { vaultClient, chainClient, startLedger, auditorSk } = params;

  const [vaultStats, inboundMuxedDeposits, vaultEvents, confRes] = await Promise.all([
    vaultClient.getStats(),
    fetchMuxedDeposits(vaultClient.transport.server, {
      underlyingSac: vaultClient.underlyingSac,
      vaultContractId: vaultClient.vaultId,
      startLedger,
    }),
    vaultClient.fetchVaultEvents(startLedger),
    fetchEvents(chainClient, { startLedger }),
  ]);

  const payrollEntries: XRayPayrollEntry[] = [];
  let totalDecryptedPayrollOut = 0n;
  let totalDecryptedWithdrawals = 0n;
  let allChannelsVerified = true;

  for (const ev of confRes.events as ConfidentialEvent[]) {
    if (ev.type === "transfer") {
      const entry: XRayPayrollEntry = {
        txHash: ev.txHash,
        ledger: ev.ledger,
        cursor: ev.cursor,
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
      };
      if (auditorSk !== undefined) {
        const dec = auditTransfer(auditorSk, ev);
        entry.auditorView = {
          amount: dec.amount,
          senderPostBalance: dec.senderBalance,
          channelsAgree: dec.channelsAgree,
        };
        if (!dec.channelsAgree) allChannelsVerified = false;
        totalDecryptedPayrollOut += dec.amount;
      }
      payrollEntries.push(entry);
    } else if (ev.type === "withdraw") {
      const entry: XRayPayrollEntry = {
        txHash: ev.txHash,
        ledger: ev.ledger,
        cursor: ev.cursor,
        type: "withdraw",
        from: ev.from,
        to: ev.to,
        publicView: {
          ephemeralKeyHex: "0x" + bytesToHex(pointToBytes(ev.rE)),
          saltHex: toHex32(ev.sigma),
          encryptedAmountHex: toHex32(ev.bTilde),
          auditorCipherHex: toHex32(ev.bAudS),
          amountVisibleOnChain: true,
        },
        rawEvent: ev,
      };
      if (auditorSk !== undefined) {
        const dec = auditWithdraw(auditorSk, ev);
        entry.auditorView = {
          amount: ev.amount,
          senderPostBalance: dec.senderBalance,
          channelsAgree: true,
        };
        totalDecryptedWithdrawals += ev.amount;
      }
      payrollEntries.push(entry);
    }
  }

  const totalInboundMuxed = inboundMuxedDeposits.reduce((acc, d) => acc + d.amount, 0n);

  return {
    generatedAtIso: new Date().toISOString(),
    vaultStats,
    inboundMuxedDeposits,
    shieldBatches: vaultEvents.shielded,
    payrollEntries,
    totals: {
      totalInboundMuxed,
      totalShielded: vaultStats.totalShielded,
      totalDecryptedPayrollOut,
      totalDecryptedWithdrawals,
      unshieldedVaultBalance: vaultStats.liveBalance,
      auditorUnlocked: auditorSk !== undefined,
      allChannelsVerified,
    },
  };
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
      "VireTreasuryVault",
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
      p.auditorView ? formatUsdc(p.auditorView.amount) : "ENCRYPTED",
      "ULTRAHONK_PEDERSEN",
      p.auditorView ? (p.auditorView.channelsAgree ? "DUAL_CHANNEL_VERIFIED" : "MISMATCH") : "LOCKED",
    ]);
  }
  return rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
}
