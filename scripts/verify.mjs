#!/usr/bin/env node
/**
 * Opal — One-Command Judge Verification (`npm run verify`)
 *
 * Works with ZERO environment variables or secrets:
 *   - If `OPAL_RELAYER_API_KEY` (or `OZ_RELAYER_API_KEY`) is set, submits confidential calls
 *     gaslessly via OpenZeppelin Relayer Channels (`https://channels.openzeppelin.com/testnet`).
 *   - If unset, automatically falls back to direct Stellar Protocol 30 Testnet RPC
 *     using the pre-funded Testnet sandbox accounts.
 *
 * Proves every claim end-to-end:
 *   1. Rust unit tests + 256 `proptest` fuzz invariants on `OpalTreasuryVault` (SDK 30)
 *   2. Strict TypeScript build of `@opal/sdk` natively on `@stellar/stellar-sdk@17.4.0`
 *   3. Live Protocol 30 Testnet reconciliation of seeded pooled invoices -> confidential payroll
 *   4. Fresh live on-chain round-trip:
 *        Create CAP-84 W-invoice -> Raw SAC transfer to W... -> Verify SAC `to_muxed_id` event
 *        -> Proofless `shield_to_payroll` -> Real UltraHonk `confidential_transfer`
 *        -> Verify public chain hides amount -> Auditor View Key decrypts exact payout
 *        -> Employee generates & verifies ZK "Proof of Income" (`disclose_recipient`)!
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ChainClient,
  CircuitProver,
  MemoryStore,
  OpalTransport,
  OpalVaultClient,
  StateEngine,
  addressToField,
  auditTransfer,
  buildReconciliationReport,
  buildTransferWitness,
  decodeInvoiceAddress,
  deriveKeys,
  fetchEvents,
  fetchMuxedDeposits,
  formatUsdc,
  generateRecipientKeys,
  invokeConfidentialMerge,
  invokeConfidentialTransfer,
  keypairOpalSigner,
  loadCircuit,
  loadDisclosureCircuit,
  loadDisclosureVkPin,
  newDisclosureRequest,
  parseUsdc,
  pointFromBytes,
  proveRecipientDisclosure,
  verifyDisclosure,
} from "../packages/opal-sdk/dist/node.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_PATH = join(ROOT, "packages/opal-sdk/src/deployment.testnet.json");

function banner(title) {
  console.log(`\n━━━ ${title} ━━━`);
}

banner("1/4 Rust Contract Unit & Proptest Fuzz Suite (soroban-sdk 30.0.0)");
execSync("cargo test --manifest-path contracts/opal-treasury-vault/Cargo.toml", {
  cwd: ROOT,
  stdio: "inherit",
});
console.log("✓ All OpalTreasuryVault unit tests + 256 proptest fuzz invariants passed");

banner("2/4 TypeScript SDK Strict Typecheck & Unit Tests (@stellar/stellar-sdk 17.4.0)");
execSync("npm --workspace @opal/sdk run typecheck && npm --workspace @opal/sdk test", {
  cwd: ROOT,
  stdio: "inherit",
});
console.log("✓ @opal/sdk compiled, typechecked, and passed all unit tests");

banner("3/4 Live Protocol 30 Testnet Audit & Opal X-Ray Reconciliation");
const deploy = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
const relayerApiKey =
  (process.env.OPAL_RELAYER_API_KEY ?? process.env.OZ_RELAYER_API_KEY)?.trim() || undefined;
const relayerBaseUrl =
  (process.env.OPAL_RELAYER_BASE_URL ?? process.env.OZ_RELAYER_BASE_URL)?.trim() ||
  "https://channels.openzeppelin.com/testnet";

const transport = new OpalTransport({
  rpcUrl: deploy.rpcUrl,
  networkPassphrase: deploy.networkPassphrase,
  relayer: relayerApiKey ? { baseUrl: relayerBaseUrl, apiKey: relayerApiKey } : undefined,
});

console.log(
  `  Network: Stellar Protocol ${deploy.protocolVersion} Testnet | Submission mode: ${
    transport.hasRelayer
      ? "OpenZeppelin Relayer Channels (gasless)"
      : "Direct RPC (zero-key local fallback)"
  }`,
);
console.log(`  Vault:              ${deploy.contracts.vault}`);
console.log(`  oUSDC SAC:          ${deploy.contracts.underlyingSac}`);
console.log(`  Confidential Token: ${deploy.contracts.confidentialToken}`);

const vault = new OpalVaultClient({
  transport,
  vaultId: deploy.contracts.vault,
  underlyingSac: deploy.contracts.underlyingSac,
});
const chainClient = new ChainClient({
  rpcUrl: deploy.rpcUrl,
  networkPassphrase: deploy.networkPassphrase,
  contracts: {
    token: deploy.contracts.confidentialToken,
    verifier: deploy.contracts.verifier,
    auditor: deploy.contracts.auditor,
  },
});

const auditorSk = BigInt("0x" + deploy.sandbox.auditor.viewKeyHex);
const auditorPub = pointFromBytes(Buffer.from(deploy.sandbox.auditor.publicKeyHex, "hex"));

// Public X-Ray view (no auditor key) MUST hide transfer amounts
const publicReport = await buildReconciliationReport({
  vaultClient: vault,
  chainClient,
  startLedger: deploy.startLedger,
});
assert.equal(publicReport.totals.auditorUnlocked, false);
assert.ok(publicReport.payrollEntries.length >= 3, "expected at least 3 seeded confidential payouts");
assert.equal(publicReport.payrollEntries[0].auditorView, undefined);
assert.equal(publicReport.payrollEntries[0].publicView.amountVisibleOnChain, false);

// Auditor View Key decrypts exact payroll without employee cooperation
const auditedReport = await buildReconciliationReport({
  vaultClient: vault,
  chainClient,
  startLedger: deploy.startLedger,
  auditorSk,
});
assert.equal(auditedReport.totals.auditorUnlocked, true);
assert.equal(auditedReport.totals.allChannelsVerified, true);
assert.ok(auditedReport.conservation, "expected accounting conservation proof");
assert.equal(
  auditedReport.conservation.publicVaultBalanced,
  true,
  `expected $0.00 public vault variance, got ${auditedReport.conservation.publicVaultVariance}`,
);
assert.equal(
  auditedReport.conservation.payrollPoolBalanced,
  true,
  `expected $0.00 confidential payroll variance, got ${auditedReport.conservation.payrollPoolVariance}`,
);
assert.ok(
  auditedReport.totals.totalInboundMuxed >= parseUsdc(15_000),
  "expected >= $15,000 in CAP-84 W-address invoices",
);
assert.ok(
  auditedReport.totals.totalDecryptedPayrollOut >= parseUsdc(12_000),
  "expected >= $12,000 in Auditor-decrypted confidential payouts",
);
console.log(
  `  ✓ Inbound CAP-84 W-invoices:     ${formatUsdc(auditedReport.totals.totalInboundMuxed)} (${auditedReport.inboundMuxedDeposits.length} txs)`,
);
console.log(
  `  ✓ Lump-sum shielded to payroll:  ${formatUsdc(auditedReport.totals.totalShielded)} (${auditedReport.shieldBatches.length} batch(es))`,
);
console.log(
  `  ✓ Auditor-decrypted payouts:     ${formatUsdc(auditedReport.totals.totalDecryptedPayrollOut)} (dual-channel verified: ${auditedReport.totals.allChannelsVerified})`,
);
console.log(
  `  ✓ Accounting conservation:       public variance ${formatUsdc(auditedReport.conservation.publicVaultVariance)} | confidential payroll variance ${formatUsdc(auditedReport.conservation.payrollPoolVariance)}`,
);

banner("4/4 Live On-Chain E2E Round-Trip (W-Invoice -> Shield -> UltraHonk -> Auditor -> ZK Proof-of-Income)");
const companySigner = keypairOpalSigner(deploy.sandbox.company.secretKey, deploy.networkPassphrase);
const customerSigner = keypairOpalSigner(deploy.sandbox.customer.secretKey, deploy.networkPassphrase);
const alice = deploy.sandbox.employees[0];

const invoiceId = BigInt(100_000 + Math.floor(Math.random() * 899_999));
const verifyAmount = parseUsdc(125); // $125.00 oUSDC live verification invoice
const wAddr = vault.invoiceAddress(invoiceId);
const decoded = decodeInvoiceAddress(wAddr);
assert.equal(decoded.contractId, deploy.contracts.vault);
assert.equal(decoded.invoiceId, invoiceId);
console.log(`  1. Generated CAP-84 W-address for Invoice #${invoiceId}: ${wAddr}`);

const roundTripStart = await chainClient.latestLedger();
const rawPay = await vault.payInvoiceRawSac({
  invoiceId,
  amount: verifyAmount,
  signer: customerSigner,
});
console.log(`  2. Raw oUSDC_SAC.transfer(Customer -> W_${invoiceId}, $125.00) tx: ${rawPay.hash} (${rawPay.mode})`);

const newDeposits = await fetchMuxedDeposits(transport.server, {
  underlyingSac: deploy.contracts.underlyingSac,
  vaultContractId: deploy.contracts.vault,
  startLedger: roundTripStart,
});
const matchedDeposit = newDeposits.find((d) => d.invoiceId === invoiceId);
assert.ok(matchedDeposit, `expected CAP-84 SAC event with to_muxed_id=${invoiceId}`);
assert.equal(matchedDeposit.amount, verifyAmount);
console.log(`  3. Verified CAP-84 SAC event to_muxed_id=${matchedDeposit.invoiceId} amount=${formatUsdc(matchedDeposit.amount)}`);

const shieldRes = await vault.shieldToPayroll({
  amount: verifyAmount,
  invoiceIds: [invoiceId],
  signer: companySigner,
});
console.log(`  4. Proofless OpalTreasuryVault.shield_to_payroll($125.00) tx: ${shieldRes.hash} (${shieldRes.cpuInsns?.toLocaleString()} CPU)`);

const mergeRes = await invokeConfidentialMerge({
  transport,
  tokenContractId: deploy.contracts.confidentialToken,
  signer: companySigner,
  account: deploy.sandbox.company.publicKey,
});
console.log(`  5. ConfidentialToken.merge(Company) tx: ${mergeRes.hash}`);

// Reconstruct Company's exact opening purely from Testnet events (zero local DB!)
const addrF = addressToField(deploy.contracts.confidentialToken);
const companyKeys = deriveKeys(BigInt("0x" + deploy.sandbox.company.confidentialSkHex), addrF);
const aliceKeys = deriveKeys(BigInt("0x" + alice.confidentialSkHex), addrF);

const companyEngine = new StateEngine({
  client: chainClient,
  store: new MemoryStore(),
  keys: companyKeys,
  address: deploy.sandbox.company.publicKey,
  fromLedger: deploy.startLedger,
});
const companyState = await companyEngine.sync();
assert.ok(companyState.spendable.v >= verifyAmount, "company spendable balance too low");

// Generate REAL UltraHonk proof and submit confidential_transfer($125.00 -> Alice)
const txProver = new CircuitProver(loadCircuit("transfer"));
const t0 = performance.now();
const tw = buildTransferWitness({
  keys: companyKeys,
  v: companyState.spendable.v,
  r: companyState.spendable.r,
  amount: verifyAmount,
  pvkB: aliceKeys.PVK,
  kAudR: auditorPub,
  kAudS: auditorPub,
});
const { proof } = await txProver.prove(tw.inputs);
const proveMs = Math.round(performance.now() - t0);
await txProver.destroy();

const payRes = await invokeConfidentialTransfer({
  transport,
  tokenContractId: deploy.contracts.confidentialToken,
  signer: companySigner,
  from: deploy.sandbox.company.publicKey,
  to: alice.publicKey,
  witness: tw,
  proof,
});
console.log(
  `  6. Real UltraHonk confidential_transfer(Company -> Alice, $125.00 hidden) proved in ${proveMs}ms | tx: ${payRes.hash} (${payRes.cpuInsns?.toLocaleString()} CPU, mode=${payRes.mode})`,
);

// Auditor decrypts the brand-new payout straight from Testnet RPC events
const { events: newConfEvents } = await fetchEvents(chainClient, { startLedger: roundTripStart });
const liveTransferEv = newConfEvents.find(
  (e) => e.type === "transfer" && e.txHash === payRes.hash,
);
assert.ok(liveTransferEv && liveTransferEv.type === "transfer", "expected live transfer event");
const audDec = auditTransfer(auditorSk, liveTransferEv);
assert.equal(audDec.amount, verifyAmount);
assert.equal(audDec.channelsAgree, true);
console.log(
  `  7. Auditor View Key decrypted live Testnet payout: ${formatUsdc(audDec.amount)} (dual-channel agreement: ${audDec.channelsAgree})`,
);

// Employee (Alice) generates & landlord verifies a REAL ZK "Proof of Income" (disclose_recipient)
const landlordKeys = generateRecipientKeys();
const incomeReq = newDisclosureRequest(landlordKeys);
const discProver = new CircuitProver(loadDisclosureCircuit("disclose_recipient"), { zk: true });
const tDisc0 = performance.now();
const bundle = await proveRecipientDisclosure({
  keys: aliceKeys,
  event: liveTransferEv,
  request: incomeReq,
  prover: discProver,
});
const discProveMs = Math.round(performance.now() - tDisc0);

const vkPin = loadDisclosureVkPin("disclose_recipient");
const verified = await verifyDisclosure({
  client: chainClient,
  bundle,
  request: incomeReq,
  keys: landlordKeys,
  prover: discProver,
  pinnedVk: vkPin.pinnedVk,
});
await discProver.destroy();
assert.equal(verified.amount, verifyAmount);
console.log(
  `  8. Employee ZK Proof of Income (disclose_recipient) proved in ${discProveMs}ms & cryptographically verified by 3rd party: ${formatUsdc(verified.amount)}!`,
);

console.log("\n✅ ALL OPAL VERIFICATION CHECKS PASSED ON STELLAR PROTOCOL 30 TESTNET!\n");
