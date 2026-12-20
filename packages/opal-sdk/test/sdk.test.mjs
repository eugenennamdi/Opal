/**
 * Deterministic unit tests for `@opal/sdk` using Node's native `node:test` runner
 * (zero external test framework dependencies, zero network required).
 *
 * Covers:
 *   1. Protocol 30 CAP-84 `W...` muxed contract address encoding/decoding & validation
 *   2. Exact 7-decimal USDC stroop parsing & formatting
 *   3. Grumpkin key derivation, transfer witness construction, dual-channel auditor
 *      decryption, wrong-key rejection, in-memory `applyAuditorKeyToReport`, and CSV export
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Keypair } from "@stellar/stellar-sdk";
import {
  H,
  TESTNET_DEPLOYMENT,
  addressToField,
  applyAuditorKeyToReport,
  auditTransfer,
  buildTransferWitness,
  decodeInvoiceAddress,
  deriveKeys,
  encodeInvoiceAddress,
  exportAuditCsv,
  formatUsdc,
  formatUsdcInput,
  parseUsdc,
  pointToBytes,
  randomScalar,
  resolveSafeStartLedger,
  scalarMul,
  toHex32,
} from "../dist/index.js";

describe("CAP-84 muxed contract address codec (Protocol 30)", () => {
  const vaultId = TESTNET_DEPLOYMENT.contracts.vault;

  it("round-trips boundary u64 invoice IDs deterministically", () => {
    const ids = [1n, 1001n, 9042n, 9007199254740991n, 0xffff_ffff_ffff_ffffn];
    for (const id of ids) {
      const wAddr = encodeInvoiceAddress(vaultId, id);
      assert.ok(wAddr.startsWith("W"), `expected W... strkey, got ${wAddr}`);
      const decoded = decodeInvoiceAddress(wAddr);
      assert.equal(decoded.contractId, vaultId);
      assert.equal(decoded.invoiceId, id);
    }
  });

  it("produces distinct W... addresses for distinct invoice IDs on one contract", () => {
    const w1 = encodeInvoiceAddress(vaultId, 1001);
    const w2 = encodeInvoiceAddress(vaultId, 1002);
    assert.notEqual(w1, w2);
  });

  it("rejects zero, negative, overflowing IDs, and non-muxed addresses", () => {
    assert.throws(() => encodeInvoiceAddress(vaultId, 0));
    assert.throws(() => encodeInvoiceAddress(vaultId, -5n));
    assert.throws(() => encodeInvoiceAddress(vaultId, 1n << 64n));
    assert.throws(() => decodeInvoiceAddress(vaultId));
    assert.throws(() => decodeInvoiceAddress(TESTNET_DEPLOYMENT.sandbox.company.publicKey));
  });
});

describe("7-decimal USDC formatting and parsing", () => {
  it("formats and parses exact stroops without floating-point drift", () => {
    assert.equal(parseUsdc("0"), 0n);
    assert.equal(parseUsdc("125"), 1_250_000_000n);
    assert.equal(parseUsdc("$15,250.75"), 152_507_500_000n);
    assert.equal(parseUsdc("0.0000001"), 1n);

    assert.equal(formatUsdc(152_507_500_000n), "$15,250.75");
    assert.equal(formatUsdc(-5_000_000n), "-$0.50");
    assert.equal(formatUsdc(1n, 7), "$0.0000001");

    // formatUsdcInput preserves sub-cent stroops without float rounding-up
    assert.equal(formatUsdcInput(0n), "0.00");
    assert.equal(formatUsdcInput(125_000_000n), "12.50");
    assert.equal(formatUsdcInput(123_490_001n), "12.3490001");
    assert.equal(parseUsdc(formatUsdcInput(123_490_001n)), 123_490_001n);
  });

  it("rejects malformed and excess-precision amounts", () => {
    assert.throws(() => parseUsdc(""));
    assert.throws(() => parseUsdc("abc"));
    assert.throws(() => parseUsdc("12.34.56"));
    assert.throws(() => parseUsdc("-10"));
    assert.throws(() => parseUsdc("0.00000001"));
    assert.throws(() => parseUsdc("1.12345678"));
  });
});

describe("Grumpkin dual-channel auditor decryption & Opal X-Ray report", () => {
  it("decrypts transfer amount and post-balance with exact dual-channel agreement", () => {
    const tokenAddrF = addressToField(TESTNET_DEPLOYMENT.contracts.confidentialToken);
    const senderKeys = deriveKeys(randomScalar(), tokenAddrF);
    const recipientKeys = deriveKeys(randomScalar(), tokenAddrF);
    const auditorSk = randomScalar();
    const auditorPub = scalarMul(auditorSk, H);
    const wrongAuditorSk = randomScalar();

    const startBalance = parseUsdc(12_000);
    const payout = parseUsdc(5_500);
    const witness = buildTransferWitness({
      keys: senderKeys,
      v: startBalance,
      r: 0n,
      amount: payout,
      pvkB: recipientKeys.PVK,
      kAudR: auditorPub,
      kAudS: auditorPub,
    });

    const p = witness.payload;
    const from = Keypair.random().publicKey();
    const to = Keypair.random().publicKey();
    const ev = {
      type: "transfer",
      ledger: 6_300_000,
      txHash: "a".repeat(64),
      cursor: "6300000-" + "a".repeat(64) + "-0-0",
      from,
      to,
      rE: p.rE,
      vTilde: p.vTilde,
      sigma: p.sigma,
      bTilde: p.bTilde,
      vAudR: p.vAudR,
      rAudR: p.rAudR,
      vAudS: p.vAudS,
      bAudS: p.bAudS,
      rAudS: p.rAudS,
    };

    // Correct auditor key decrypts exact amount & remaining pool with dual-channel match
    const dec = auditTransfer(auditorSk, ev);
    assert.equal(dec.amount, payout);
    assert.equal(dec.senderBalance, startBalance - payout);
    assert.equal(dec.channelsAgree, true);

    // Wrong auditor key cannot recover the plaintext amount
    const wrongDec = auditTransfer(wrongAuditorSk, ev);
    assert.notEqual(wrongDec.amount, payout);

    // In-memory applyAuditorKeyToReport toggles Public <-> Auditor cleanly without mutating base
    const baseReport = {
      generatedAtIso: new Date().toISOString(),
      vaultStats: {
        liveBalance: parseUsdc(3_000),
        totalCollectedHosted: parseUsdc(11_500),
        totalShielded: startBalance,
        totalPublicWithdrawn: 0n,
        batchCount: 1n,
        paused: false,
      },
      inboundMuxedDeposits: [],
      shieldBatches: [],
      vaultEvents: { created: [], paid: [], shielded: [] },
      payrollEntries: [
        {
          txHash: ev.txHash,
          ledger: ev.ledger,
          cursor: ev.cursor,
          type: "transfer",
          from,
          to,
          publicView: {
            ephemeralKeyHex: "0x" + Buffer.from(pointToBytes(ev.rE)).toString("hex"),
            saltHex: toHex32(ev.sigma),
            encryptedAmountHex: toHex32(ev.vTilde),
            auditorCipherHex: toHex32(ev.vAudS),
            amountVisibleOnChain: false,
          },
          rawEvent: ev,
        },
      ],
      totals: {
        totalInboundMuxed: parseUsdc(15_000),
        totalShielded: startBalance,
        totalDecryptedPayrollOut: 0n,
        totalDecryptedWithdrawals: 0n,
        unshieldedVaultBalance: parseUsdc(3_000),
        auditorUnlocked: false,
        allChannelsVerified: true,
      },
    };

    const unlocked = applyAuditorKeyToReport(
      {
        ...baseReport,
        treasuryAddress: from,
        treasuryDeposits: [{ ledger: ev.ledger - 5, amount: startBalance, txHash: "b".repeat(64) }],
      },
      auditorSk,
    );
    assert.equal(baseReport.totals.auditorUnlocked, false);
    assert.equal(unlocked.totals.auditorUnlocked, true);
    assert.equal(unlocked.totals.allChannelsVerified, true);
    assert.equal(unlocked.totals.totalDecryptedPayrollOut, payout);
    assert.equal(unlocked.payrollEntries[0]?.auditorView?.amount, payout);
    assert.equal(unlocked.conservation?.publicVaultBalanced, true);
    assert.equal(unlocked.conservation?.publicVaultVariance, 0n);
    assert.equal(unlocked.conservation?.payrollPoolBalanced, true);
    assert.equal(unlocked.conservation?.payrollPoolVariance, 0n);
    assert.equal(unlocked.conservation?.auditorUnspentPayrollPool, startBalance - payout);

    // Additional shield arriving AFTER last transfer (even in the SAME ledger via cursor order)
    // must add cleanly to unspent pool with 0 variance
    const extraShield = parseUsdc(1_000);
    const sameLedgerExtra = parseUsdc(250);
    const withPostShield = applyAuditorKeyToReport(
      {
        ...baseReport,
        treasuryAddress: from,
        treasuryDeposits: [
          { ledger: ev.ledger - 5, cursor: "6299995-0000000001", amount: startBalance, txHash: "b".repeat(64) },
          { ledger: ev.ledger, cursor: ev.cursor + "-z", amount: sameLedgerExtra, txHash: "d".repeat(64) },
          { ledger: ev.ledger + 10, cursor: "6300010-0000000001", amount: extraShield, txHash: "c".repeat(64) },
        ],
        vaultStats: {
          ...baseReport.vaultStats,
          liveBalance: parseUsdc(1_750),
          totalShielded: startBalance + sameLedgerExtra + extraShield,
        },
      },
      auditorSk,
    );
    assert.equal(withPostShield.conservation?.publicVaultBalanced, true);
    assert.equal(withPostShield.conservation?.payrollPoolBalanced, true);
    assert.equal(
      withPostShield.conservation?.auditorUnspentPayrollPool,
      startBalance - payout + sameLedgerExtra + extraShield,
    );

    const relocked = applyAuditorKeyToReport(unlocked, undefined);
    assert.equal(relocked.totals.auditorUnlocked, false);
    assert.equal(relocked.payrollEntries[0]?.auditorView, undefined);

    // CSV export redacts amounts when locked, escapes quotes, and neutralizes formula injection
    const lockedCsv = exportAuditCsv(baseReport, {
      [from]: 'Opal "HQ"',
      [to]: '=HYPERLINK("https://evil.example","Alice")',
    });
    assert.ok(lockedCsv.includes('"ENCRYPTED"'));
    assert.ok(lockedCsv.includes('"Opal ""HQ"""')); // RFC 4180 quote escaping
    assert.ok(lockedCsv.includes(`"'=HYPERLINK(""https://evil.example"",""Alice"")"`));

    const bypassCsv = exportAuditCsv(baseReport, {
      [from]: " =1+1",
      [to]: "-$1+CMD('calc')",
    });
    assert.ok(bypassCsv.includes(`"' =1+1"`));
    assert.ok(bypassCsv.includes(`"'-$1+CMD('calc')"`));

    const unlockedCsv = exportAuditCsv(unlocked, { [from]: "Opal Treasury", [to]: "Alice Chen" });
    assert.ok(unlockedCsv.includes('"$5,500.00"'));
    assert.ok(unlockedCsv.includes('"DUAL_CHANNEL_VERIFIED"'));
  });
});

describe("Soroban RPC 7-day retention floor clamping", () => {
  it("clamps aged-out startLedger to oldestLedger + 1 without throwing", async () => {
    const mockServer = {
      async getHealth() {
        return { oldestLedger: 6_250_000, latestLedger: 6_370_000, status: "healthy" };
      },
    };
    const aged = await resolveSafeStartLedger(mockServer, 6_100_000);
    assert.equal(aged.clamped, true);
    assert.equal(aged.effectiveStartLedger, 6_250_001);
    assert.equal(aged.oldestLedger, 6_250_000);

    const fresh = await resolveSafeStartLedger(mockServer, 6_300_000);
    assert.equal(fresh.clamped, false);
    assert.equal(fresh.effectiveStartLedger, 6_300_000);
  });

  it("degrades safely to requested startLedger if getHealth fails", async () => {
    const failingServer = {
      async getHealth() {
        throw new Error("health unavailable");
      },
    };
    const res = await resolveSafeStartLedger(failingServer, 6_300_000);
    assert.equal(res.clamped, false);
    assert.equal(res.effectiveStartLedger, 6_300_000);
    assert.equal(res.oldestLedger, 0);
  });
});
