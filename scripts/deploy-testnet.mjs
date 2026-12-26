#!/usr/bin/env node
/**
 * Deploys the production Opal Protocol 30 Testnet contract suite:
 *   1. Dedicated `oUSDC` (Testnet USDC) Classic Asset + Stellar Asset Contract (SAC)
 *   2. Fresh OpenZeppelin Confidential `AllowlistPolicy` + `CompliantToken` wrapping `oUSDC`
 *      (wired to our shared Protocol 30 Testnet Verifier + Auditor + Factory registries)
 *   3. Production `OpalTreasuryVault` (`soroban-sdk 30.0.0`, CAP-84 `W...` muxed invoicing)
 *   4. Interactive Testnet Sandbox actors (Company, Customer, Alice, Bob, Charlie) + Auditor
 *   5. Seeds the canonical pooled-invoicing -> lump-sum shield -> split confidential payroll story
 *      with REAL UltraHonk proofs verified on-chain!
 *
 * Checkpointed: safe to re-run if Testnet RPC briefly resets.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import {
  ChainClient,
  CircuitProver,
  H,
  OpalTransport,
  OpalVaultClient,
  STELLAR_TESTNET,
  addressToField,
  allowUser,
  auditTransfer,
  buildRegisterWitness,
  buildTransferWitness,
  deployAllowlistAndToken,
  deriveKeys,
  fetchEvents,
  fundWithFriendbot,
  invokeConfidentialMerge,
  invokeConfidentialRegister,
  invokeConfidentialTransfer,
  keypairOpalSigner,
  keypairSigner,
  loadCircuit,
  parseUsdc,
  pointToBytes,
  randomScalar,
  scalarMul,
  withRpcRetry,
} from "../packages/opal-sdk/dist/node.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VAULT_WASM_PATH = join(
  ROOT,
  "contracts/opal-treasury-vault/target/wasm32v1-none/release/opal_treasury_vault.wasm",
);
const DEPLOY_OUT = join(ROOT, "packages/opal-sdk/src/deployment.testnet.json");
const CHECKPOINT_PATH = join(ROOT, ".opal-deploy-checkpoint.json");

// Shared Protocol 30 Testnet OpenZeppelin registries (deployed from OpenZeppelin/stellar-contracts@a3725b84,
// soroban-sdk 30.0.0, with all 6 UltraHonk VKs already registered).
const SHARED_REGISTRIES = {
  verifier: "CDBS5MQSTPJCEH3MKSNEFUMYMOCXZNMO4Y7VAVNIG3KQZRVF7OGLJ3IL",
  auditor: "CC4FLEE3NQS42YAFHMVZV7366KZAZYJZ7CU4CFT6QPKDT6IU2F7C3DIG",
  factory: "CCEIIY7T2ESFPUVP6GM2RPZNJUWZGGYJGW3GXPSG424LAIRL74YD5TDZ",
};

const registryAdminSecret = process.env.OPAL_REGISTRY_ADMIN_SECRET?.trim();
if (!registryAdminSecret) {
  throw new Error(
    "Set OPAL_REGISTRY_ADMIN_SECRET (Testnet admin key for the shared AuditorRegistry/Factory) before running deploy:testnet.",
  );
}

const { rpcUrl, networkPassphrase, friendbotUrl } = STELLAR_TESTNET;
const transport = new OpalTransport({ rpcUrl, networkPassphrase });

let cp = existsSync(CHECKPOINT_PATH)
  ? JSON.parse(readFileSync(CHECKPOINT_PATH, "utf8"))
  : { accounts: {}, contracts: {}, txHashes: {}, seeded: {} };
const save = () => writeFileSync(CHECKPOINT_PATH, JSON.stringify(cp, null, 2));

async function ensureKp(name) {
  if (cp.accounts[name]) return Keypair.fromSecret(cp.accounts[name]);
  const kp = Keypair.random();
  await fundWithFriendbot(kp.publicKey(), friendbotUrl);
  cp.accounts[name] = kp.secret();
  save();
  console.log(`  ✓ funded ${name}: ${kp.publicKey()}`);
  return kp;
}

console.log("🚀 Deploying Opal Production Suite on Stellar Protocol 30 Testnet...\n");

const regAdmin = Keypair.fromSecret(registryAdminSecret);
const issuer = await ensureKp("issuer");
const company = await ensureKp("company");
const customer = await ensureKp("customer");
const alice = await ensureKp("alice");
const bob = await ensureKp("bob");
const charlie = await ensureKp("charlie");

// 1. Deploy dedicated oUSDC Classic Asset + SAC (7 decimals)
const oUsdcAsset = new Asset("oUSDC", issuer.publicKey());
const oUsdcSac = oUsdcAsset.contractId(networkPassphrase);
if (!cp.contracts.underlyingSac) {
  await transport.submitOperation(
    issuer,
    Operation.createStellarAssetContract({ asset: oUsdcAsset }),
    "deploy:oUSDC_SAC",
  );
  cp.contracts.underlyingSac = oUsdcSac;
  save();
  console.log(`  ✓ deployed oUSDC SAC: ${oUsdcSac}`);
}

// Open oUSDC trustlines for classic G-accounts & mint Testnet oUSDC to Customer ($500,000) & Company ($25,000)
if (!cp.seeded.trustlinesAndMint) {
  for (const [label, kp] of [
    ["company", company],
    ["customer", customer],
    ["alice", alice],
    ["bob", bob],
    ["charlie", charlie],
  ]) {
    await transport.submitOperation(
      kp,
      Operation.changeTrust({ asset: oUsdcAsset }),
      `changeTrust:${label}`,
    );
  }
  const issuerSigner = keypairOpalSigner(issuer.secret(), networkPassphrase);
  await transport.invokeContract({
    contractId: oUsdcSac,
    method: "mint",
    args: [new Address(customer.publicKey()).toScVal(), nativeToScVal(parseUsdc(500_000), { type: "i128" })],
    signer: issuerSigner,
  });
  await transport.invokeContract({
    contractId: oUsdcSac,
    method: "mint",
    args: [new Address(company.publicKey()).toScVal(), nativeToScVal(parseUsdc(25_000), { type: "i128" })],
    signer: issuerSigner,
  });
  cp.seeded.trustlinesAndMint = true;
  save();
  console.log("  ✓ opened oUSDC trustlines & minted $500,000 oUSDC to Customer + $25,000 to Company");
}

// 2. Register dedicated Opal Auditor Key on shared Auditor Registry (auto-select next free ID >= 9)
async function findNextFreeAuditorId(startId = 9) {
  for (let id = startId; id < startId + 200; id++) {
    const tx = new TransactionBuilder(
      new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"),
      { fee: BASE_FEE, networkPassphrase },
    )
      .addOperation(new Contract(SHARED_REGISTRIES.auditor).call("get_key", xdr.ScVal.scvU32(id)))
      .setTimeout(30)
      .build();
    const sim = await transport.server.simulateTransaction(tx);
    const exists = !rpc.Api.isSimulationError(sim) && sim.result?.retval?.type !== "scvVoid";
    if (!exists) return id;
  }
  throw new Error("Could not find a free auditor_id on AuditorRegistry");
}

if (!cp.auditorSkHex || !cp.auditorId) {
  const auditorId = cp.auditorId ?? (await findNextFreeAuditorId(9));
  const audSk = randomScalar();
  const audPub = scalarMul(audSk, H);
  const regAdminSigner = keypairOpalSigner(regAdmin.secret(), networkPassphrase);
  await transport.invokeContract({
    contractId: SHARED_REGISTRIES.auditor,
    method: "register_key",
    args: [
      xdr.ScVal.scvU32(auditorId),
      xdr.ScVal.scvBytes(new Uint8Array(pointToBytes(audPub))),
      new Address(regAdmin.publicKey()).toScVal(),
    ],
    signer: regAdminSigner,
  });
  cp.auditorId = auditorId;
  cp.auditorSkHex = audSk.toString(16).padStart(64, "0");
  cp.auditorPubHex = Buffer.from(pointToBytes(audPub)).toString("hex");
  save();
  console.log(`  ✓ registered Opal Auditor View Key (auditor_id=${auditorId})`);
}
const AUDITOR_ID = cp.auditorId;
const auditorSk = BigInt("0x" + cp.auditorSkHex);
const auditorPub = scalarMul(auditorSk, H);

// 3. Deploy Opal AllowlistPolicy + CompliantToken (wrapping oUSDC SAC, sac_passthrough: false)
const companyChainSigner = keypairSigner(company.secret(), networkPassphrase);
const companyOpalSigner = keypairOpalSigner(company.secret(), networkPassphrase);
const customerOpalSigner = keypairOpalSigner(customer.secret(), networkPassphrase);
const aliceOpalSigner = keypairOpalSigner(alice.secret(), networkPassphrase);
const bobOpalSigner = keypairOpalSigner(bob.secret(), networkPassphrase);
const charlieOpalSigner = keypairOpalSigner(charlie.secret(), networkPassphrase);

const chainClient = new ChainClient({
  rpcUrl,
  networkPassphrase,
  contracts: {
    token: cp.contracts.confidentialToken ?? "",
    verifier: SHARED_REGISTRIES.verifier,
    auditor: SHARED_REGISTRIES.auditor,
  },
});

if (!cp.contracts.confidentialToken) {
  const wiring = {
    factory: SHARED_REGISTRIES.factory,
    underlying: oUsdcSac,
    verifier: SHARED_REGISTRIES.verifier,
    auditor: SHARED_REGISTRIES.auditor,
  };
  const salt = Math.floor(Math.random() * 1_000_000_000);
  const deployed = await withRpcRetry("deployAllowlistAndToken", () =>
    deployAllowlistAndToken(
      chainClient,
      companyChainSigner,
      wiring,
      {
        policyAdmin: company.publicKey(),
        policyManager: company.publicKey(),
        tokenAdmin: company.publicKey(),
        sacPassthrough: false,
      },
      salt,
    ),
  );
  cp.contracts.allowlist = deployed.policy;
  cp.contracts.confidentialToken = deployed.token;
  save();
  console.log(`  ✓ deployed Opal AllowlistPolicy: ${deployed.policy}`);
  console.log(`  ✓ deployed Opal Confidential oUSDC Token: ${deployed.token}`);
}
chainClient.cfg.contracts.token = cp.contracts.confidentialToken;

// 4. Upload & Deploy production OpalTreasuryVault (soroban-sdk 30.0.0)
if (!cp.contracts.vault) {
  const vaultWasm = readFileSync(VAULT_WASM_PATH);
  const up = await transport.submitOperation(
    company,
    Operation.uploadContractWasm({ wasm: vaultWasm }),
    "upload:opal_treasury_vault",
  );
  const wasmHash = Buffer.from(up.returnValue.bytes.toBytes());
  const dep = await transport.submitOperation(
    company,
    Operation.createCustomContract({
      address: new Address(company.publicKey()),
      wasmHash,
      constructorArgs: [
        new Address(company.publicKey()).toScVal(),
        new Address(company.publicKey()).toScVal(),
        new Address(oUsdcSac).toScVal(),
        new Address(cp.contracts.confidentialToken).toScVal(),
      ],
      salt: Buffer.from(Keypair.random().rawPublicKey()),
    }),
    "create:opal_treasury_vault",
  );
  cp.contracts.vault = Address.fromScVal(dep.returnValue).toString();
  save();
  console.log(`  ✓ deployed OpalTreasuryVault (SDK 30): ${cp.contracts.vault}`);
}

// 5. Allowlist Vault, Company, Alice, Bob, Charlie
if (!cp.seeded.allowlisted) {
  for (const who of [
    cp.contracts.vault,
    company.publicKey(),
    alice.publicKey(),
    bob.publicKey(),
    charlie.publicKey(),
  ]) {
    await withRpcRetry(`allow:${who.slice(0, 6)}`, () =>
      allowUser(chainClient, companyChainSigner, cp.contracts.allowlist, who, company.publicKey()),
    );
  }
  cp.seeded.allowlisted = true;
  save();
  console.log("  ✓ allowlisted Vault, Company, Alice, Bob, and Charlie");
}

// Record startLedger right before confidential registrations & seed invoices
if (!cp.startLedger) {
  cp.startLedger = await withRpcRetry("latestLedger", () => chainClient.latestLedger());
  save();
}

// 6. Generate deterministic confidential Grumpkin keys & register Company + Employees on-chain
const addrF = addressToField(cp.contracts.confidentialToken);
for (const name of ["company", "alice", "bob", "charlie"]) {
  if (!cp.accounts[name + "ConfSkHex"]) {
    cp.accounts[name + "ConfSkHex"] = randomScalar().toString(16).padStart(64, "0");
    save();
  }
}
const keys = {
  company: deriveKeys(BigInt("0x" + cp.accounts.companyConfSkHex), addrF),
  alice: deriveKeys(BigInt("0x" + cp.accounts.aliceConfSkHex), addrF),
  bob: deriveKeys(BigInt("0x" + cp.accounts.bobConfSkHex), addrF),
  charlie: deriveKeys(BigInt("0x" + cp.accounts.charlieConfSkHex), addrF),
};

const regProver = new CircuitProver(loadCircuit("register"));
for (const [label, kp, signer, k] of [
  ["company", company, companyOpalSigner, keys.company],
  ["alice", alice, aliceOpalSigner, keys.alice],
  ["bob", bob, bobOpalSigner, keys.bob],
  ["charlie", charlie, charlieOpalSigner, keys.charlie],
]) {
  if (cp.txHashes[`register_${label}`]) continue;
  const w = buildRegisterWitness(k, kp.publicKey());
  const { proof } = await regProver.prove(w.inputs);
  const res = await invokeConfidentialRegister({
    transport,
    tokenContractId: cp.contracts.confidentialToken,
    signer,
    account: kp.publicKey(),
    auditorId: AUDITOR_ID,
    witness: w,
    proof,
  });
  cp.txHashes[`register_${label}`] = res.hash;
  save();
  console.log(`  ✓ registered ${label} on ConfidentialToken (${res.cpuInsns?.toLocaleString()} CPU) tx: ${res.hash}`);
}
await regProver.destroy();

// 7. Seed the Canonical Flagship Story on Live Protocol 30 Testnet:
//    3 Pooled Invoices (#1001=$4,500 RAW W-SAC, #1002=$6,500 Hosted, #1003=$6,000 Hosted) = $17,000
//    -> Lump-Sum Proofless Shield ($14,000) leaving $3,000 operating reserve
//    -> Split Confidential Payroll: Alice ($5,500), Bob ($4,000), Charlie ($2,500) = $12,000
//    -> Leaves $2,000 already merged in Private Payroll so judges can test live browser UltraHonk on click 1!
const vault = new OpalVaultClient({
  transport,
  vaultId: cp.contracts.vault,
  underlyingSac: oUsdcSac,
});

const dueAt = Math.floor(Date.now() / 1000) + 86400 * 30;
if (!cp.seeded.invoices) {
  await vault.createInvoice({ invoiceId: 1001, expectedAmount: parseUsdc(4500), dueAt, memo: "Q4 API Platform Retainer · Northstar Corp", signer: companyOpalSigner });
  await vault.createInvoice({ invoiceId: 1002, expectedAmount: parseUsdc(6500), dueAt, memo: "Enterprise Settlement Integration · Northstar Corp", signer: companyOpalSigner });
  await vault.createInvoice({ invoiceId: 1003, expectedAmount: parseUsdc(6000), dueAt, memo: "Dedicated Node SLA (Dec 2026) · Northstar Corp", signer: companyOpalSigner });
  // Seed one live unpaid invoice (#1004) so judges can immediately test Raw W-SAC or Hosted Checkout!
  const openDueAt = Math.floor(Date.now() / 1000) + 86400 * 14;
  const r4 = await vault.createInvoice({ invoiceId: 1004, expectedAmount: parseUsdc(2400), dueAt: openDueAt, memo: "Q1 Security & Compliance Retainer · Northstar Corp", signer: companyOpalSigner });

  // #1001 paid via RAW universal SAC transfer directly to CAP-84 W-address!
  const r1 = await vault.payInvoiceRawSac({ invoiceId: 1001, amount: parseUsdc(4500), signer: customerOpalSigner });
  // #1002 & #1003 paid via hosted OpalTreasuryVault.pay_invoice(W-address)!
  const r2 = await vault.payInvoiceHosted({ invoiceId: 1002, amount: parseUsdc(6500), signer: customerOpalSigner });
  const r3 = await vault.payInvoiceHosted({ invoiceId: 1003, amount: parseUsdc(6000), signer: customerOpalSigner });
  cp.txHashes.invoice1001RawSac = r1.hash;
  cp.txHashes.invoice1002Hosted = r2.hash;
  cp.txHashes.invoice1003Hosted = r3.hash;
  cp.txHashes.invoice1004Open = r4.hash;
  cp.seeded.invoices = true;
  save();
  console.log("  ✓ seeded 3 pooled CAP-84 W-address invoices ($4,500 RAW SAC + $6,500 Hosted + $6,000 Hosted = $17,000 oUSDC) + open Invoice #1004 ($2,400)");
}

if (!cp.txHashes.shieldBatch1) {
  const s = await vault.shieldToPayroll({
    amount: parseUsdc(14_000),
    invoiceIds: [1001, 1002, 1003],
    signer: companyOpalSigner,
  });
  cp.txHashes.shieldBatch1 = s.hash;
  const m = await invokeConfidentialMerge({
    transport,
    tokenContractId: cp.contracts.confidentialToken,
    signer: companyOpalSigner,
    account: company.publicKey(),
  });
  cp.txHashes.companyMerge1 = m.hash;
  save();
  console.log(`  ✓ prooflessly shielded $14,000.00 lump-sum payroll batch + merged (${s.cpuInsns?.toLocaleString()} CPU)`);
}

if (!cp.seeded.payrollRun1) {
  const txProver = new CircuitProver(loadCircuit("transfer"));
  let curV = parseUsdc(14_000);
  let curR = 0n;

  for (const [label, empKp, empKeys, amtUsdc] of [
    ["alice", alice, keys.alice, 5500],
    ["bob", bob, keys.bob, 4000],
    ["charlie", charlie, keys.charlie, 2500],
  ]) {
    const amt = parseUsdc(amtUsdc);
    const w = buildTransferWitness({
      keys: keys.company,
      v: curV,
      r: curR,
      amount: amt,
      pvkB: empKeys.PVK,
      kAudR: auditorPub,
      kAudS: auditorPub,
    });
    const { proof } = await txProver.prove(w.inputs);
    const res = await invokeConfidentialTransfer({
      transport,
      tokenContractId: cp.contracts.confidentialToken,
      signer: companyOpalSigner,
      from: company.publicKey(),
      to: empKp.publicKey(),
      witness: w,
      proof,
    });
    cp.txHashes[`payroll_${label}`] = res.hash;
    curV = w.next.v;
    curR = w.next.r;
    save();
    console.log(`  ✓ paid ${label} $${amtUsdc}.00 privately via UltraHonk (${res.cpuInsns?.toLocaleString()} CPU) tx: ${res.hash}`);
  }
  await txProver.destroy();
  cp.seeded.payrollRun1 = true;
  save();
}

// Verify Auditor decrypts all 3 seeded payouts accurately!
const { events } = await fetchEvents(chainClient, { startLedger: cp.startLedger });
const transfers = events.filter((e) => e.type === "transfer");
const decryptedTotal = transfers.reduce((acc, ev) => acc + auditTransfer(auditorSk, ev).amount, 0n);
console.log(`  ✓ Auditor decrypted ${transfers.length} confidential payroll txs totaling $${Number(decryptedTotal) / 1e7}.00`);

const manifest = {
  network: "testnet",
  protocolVersion: 30,
  rpcUrl,
  networkPassphrase,
  friendbotUrl,
  startLedger: cp.startLedger,
  auditorId: AUDITOR_ID,
  contracts: {
    underlyingAssetCode: "oUSDC",
    underlyingIssuer: issuer.publicKey(),
    underlyingSac: oUsdcSac,
    verifier: SHARED_REGISTRIES.verifier,
    auditor: SHARED_REGISTRIES.auditor,
    factory: SHARED_REGISTRIES.factory,
    allowlist: cp.contracts.allowlist,
    confidentialToken: cp.contracts.confidentialToken,
    vault: cp.contracts.vault,
  },
  // Public Testnet Interactive Sandbox accounts (strictly Testnet-only demo actors)
  sandbox: {
    company: {
      name: "Opal Treasury (Meridian Labs)",
      publicKey: company.publicKey(),
      secretKey: company.secret(),
      confidentialSkHex: cp.accounts.companyConfSkHex,
    },
    customer: {
      name: "Northstar Corp",
      publicKey: customer.publicKey(),
      secretKey: customer.secret(),
    },
    employees: [
      {
        name: "Alice Chen",
        role: "Staff Engineer",
        publicKey: alice.publicKey(),
        secretKey: alice.secret(),
        confidentialSkHex: cp.accounts.aliceConfSkHex,
      },
      {
        name: "Bob Rivera",
        role: "Product Designer",
        publicKey: bob.publicKey(),
        secretKey: bob.secret(),
        confidentialSkHex: cp.accounts.bobConfSkHex,
      },
      {
        name: "Charlie Studio",
        role: "Design Contractor",
        publicKey: charlie.publicKey(),
        secretKey: charlie.secret(),
        confidentialSkHex: cp.accounts.charlieConfSkHex,
      },
    ],
    auditor: {
      auditorId: AUDITOR_ID,
      publicKeyHex: cp.auditorPubHex,
      viewKeyHex: cp.auditorSkHex,
    },
  },
  seedTxHashes: cp.txHashes,
};

writeFileSync(DEPLOY_OUT, JSON.stringify(manifest, null, 2) + "\n");
const wasmSha256 = createHash("sha256").update(readFileSync(VAULT_WASM_PATH)).digest("hex");
console.log(`\n✅ Wrote live Testnet deployment manifest -> ${DEPLOY_OUT}`);
console.log(`\n━━━ README-Ready Deployment Summary ━━━`);
console.log(`  startLedger:        ${manifest.startLedger}`);
console.log(`  auditorId:          ${manifest.auditorId}`);
console.log(`  vaultWasmSha256:    ${wasmSha256}`);
console.log(`  OpalTreasuryVault:  ${manifest.contracts.vault}`);
console.log(`  oUSDC SAC:          ${manifest.contracts.underlyingSac}`);
console.log(`  ConfidentialToken:  ${manifest.contracts.confidentialToken}`);
console.log(`  AllowlistPolicy:    ${manifest.contracts.allowlist}`);
console.log(`  Seed Tx Hashes:     ${JSON.stringify(manifest.seedTxHashes, null, 2)}`);
