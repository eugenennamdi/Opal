# Opal

**Opaque on the public Stellar ledger, crystal-clear with the right view key.**

[![CI](https://github.com/eugenennamdi/opal/actions/workflows/ci.yml/badge.svg)](https://github.com/eugenennamdi/opal/actions/workflows/ci.yml)
[![Stellar Protocol 30](https://img.shields.io/badge/Stellar-Protocol%2030%20%22Bell%22-111111)](https://developers.stellar.org/docs/networks/software-versions)
[![Soroban SDK](https://img.shields.io/badge/soroban--sdk-30.0.0-1f6c9f)](https://crates.io/crates/soroban-sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-346538.svg)](LICENSE)

> **Opal lets businesses collect invoices on unique Stellar addresses and pay teams privately—with built-in auditor view keys and employee proof-of-income.**

Opal is open-source confidential business treasury, muxed invoicing, and compliant payroll infrastructure built natively on **Stellar Protocol 30 ("Bell")**. It unites **CAP-84 muxed contract addresses (`W…`)**, **OpenZeppelin Confidential Tokens** (Grumpkin Pedersen commitments + Poseidon2 stream encryption proved by client-side Noir UltraHonk), and **OpenZeppelin Relayer Channels** into a single closed-loop commercial settlement pipeline—with zero backend database.

---

## Why Opal & Why Stellar Protocol 30

**Who it is for:** Global USDC-native startups, agencies, DAOs, and remote teams (10–200 staff across LATAM, Africa, Europe, and the US) paying international contractors on Stellar.

- **What breaks today:** Public stablecoin transfers expose every employee's salary and vendor margin to coworkers and competitors; shared treasury addresses create fragile memo-based AR reconciliation; and black-box mixers fail CPA audits and leave employees unable to prove income to landlords or banks.
- **Why only Stellar Protocol 30 solves all three natively on L1:**
  1. **CAP-84 `W…` muxed contract addresses** give one `OpalTreasuryVault` unlimited unique invoice addresses with zero per-invoice contract deploys or sweep gas.
  2. **Native SAC → OpenZeppelin Confidential Token shielding** pools multiple invoices into one lump-sum payroll budget prooflessly (`~15M–18M` CPU), decoupling client revenue from individual salaries.
  3. **Cryptographic confidentiality + dual-sided compliance:** On-chain balances and transfer amounts are hidden by **Grumpkin Pedersen commitments & Poseidon2 ciphertexts** while **Noir UltraHonk** proves balance conservation, non-negativity, and dual-channel auditor encryption correctness on L1—enabling both a read-only **Auditor View Key** (`$0.00` variance reconciliation) and off-chain **ZK Proof of Income** (`disclose_recipient`, `{ zk: true }`) for employees.

---

## Architecture

```mermaid
flowchart LR
  C1["Customer Wallet<br/>Raw SAC.transfer(to: W_1001)"] --> V["OpalTreasuryVault (C...)<br/>Single Protocol 30 Contract<br/>Unlimited CAP-84 W... Addresses"]
  C2["Hosted Checkout<br/>pay_invoice(to: W_1002)"] --> V
  V -->|"Proofless Lump-Sum Shield<br/>authorize_as_current_contract<br/>Live SAC Balance Check"| CT["Confidential oUSDC<br/>OpenZeppelin CompliantToken<br/>UltraHonk On-Chain Verifier"]
  CT -->|"Client-Side Noir UltraHonk<br/>Opaque Balances & Amounts"| E["Team & Vendor Payouts<br/>Alice / Bob / Charlie"]
  CT -.->|"Read-Only Grumpkin View Key<br/>Dual-Channel Decryption"| A["Opal Auditor View & X-Ray<br/>Zero Spend Authority"]
  E -.->|"Off-Chain ZK Receipt<br/>disclose_recipient"| B["Landlord / Bank Verifier<br/>Pinned to Live Chain State"]
```

### Core Primitives

1. **One Contract, Unlimited Deposit Addresses (`CAP-84 W…` Muxed Invoicing)**
   - A business deploys a single [`OpalTreasuryVault`](contracts/opal-treasury-vault/src/lib.rs) (`C…`). Every customer invoice derives a deterministic Protocol 30 muxed contract address `W… = (C_vault, u64 invoice_id)` with zero per-invoice contract deploys.
   - Customers settle via **either** raw universal `oUSDC_SAC.transfer(to: W…)` from any Stellar wallet **or** hosted `OpalTreasuryVault::pay_invoice` with on-chain expiry and no-overpayment guards.

2. **Pooled Proofless Shielding (`OpalTreasuryVault::shield_to_payroll`)**
   - Multiple invoices accumulate inside the single vault before a lump-sum payroll budget is shielded prooflessly into **OpenZeppelin Confidential oUSDC** via scoped `env.authorize_as_current_contract`, preventing 1:1 invoice-to-salary correlation leaks.
   - Reconciles against live `token::Client::balance(&self_addr)` so passive raw `W…` transfers and hosted invoice calls never desync vault solvency.

3. **Private Outbound Payroll (Browser WASM Noir UltraHonk)**
   - Payroll and supplier payouts execute with **opaque balances and opaque transfer amounts**. Proofs are generated client-side in browser WASM (`@aztec/bb.js@0.87.0` + `@noir-lang/noir_js` under `COOP`/`COEP` multithreading, `2.7s–3.9s`) and verified natively on-chain by `ultrahonk-soroban-verifier`.
   - Zero-database wallet state reconstructs private balances strictly from Soroban RPC events (`StateEngine`).

4. **Two-Sided Selective Compliance**
   - **Opal X-Ray Ledger & Auditor View:** Toggle live between **Public Ledger** (opaque on-chain ciphertexts `r_e`, `v_tilde`, `v_aud_s`) and **Opal Auditor View** (scoped read-only `auditor_id` view key decrypting every payout and post-balance with dual-channel circuit agreement, **live `$0.00` accounting conservation checks** across both the public vault and the shielded payroll pool, on-chain `AllowlistPolicyContract` visibility, and CSV export).
   - **Employee Proof of Income (`disclose_recipient`):** Employees generate portable off-chain ZK UltraHonk receipts proving an exact salary payment to a landlord or lender—verified directly against live Stellar RPC state without revealing coworkers or total balances, with 1-byte forgery tamper rejection.

5. **Gasless Relayer Transport with Zero-Key Local Fallback**
   - Dual-mode transport ([`transport.ts`](packages/opal-sdk/src/transport.ts)) submits gaslessly via **OpenZeppelin Relayer Channels** when `OPAL_RELAYER_API_KEY` is configured and transparently falls back to direct Testnet RPC when running locally with zero `.env` secrets.

---

## Repository Structure

| Path | Description |
|---|---|
| [`contracts/opal-treasury-vault/`](contracts/opal-treasury-vault/) | `soroban-sdk 30.0.0` Rust contract (`OpalTreasuryVault`), 17 unit tests + 4 `proptest` fuzz invariants (256 randomized cases), strict CEI ordering, `rustfmt` & `clippy -D warnings` clean, `wasm32v1-none` release target |
| [`packages/opal-sdk/`](packages/opal-sdk/) | Unified Protocol 30 TypeScript SDK natively on `@stellar/stellar-sdk@17.4.0` (`muxed.ts`, `vault.ts`, `confidential-ops.ts`, `transport.ts`, `reconcile.ts`, Noir circuits & VKs) + 10 `node:test` unit tests + [SDK docs](packages/opal-sdk/README.md) |
| [`apps/web/`](apps/web/) | React 19 + Vite web application with COOP/COEP browser WASM prover, interactive Testnet sandbox, Opal X-Ray Ledger, Accounting Conservation Proof, ZK Proof of Income verifier, and `/api/relay` serverless proxy |
| [`scripts/`](scripts/) | `verify.mjs` (1-command full-stack live Testnet verifier), `deploy-testnet.mjs` (full Protocol 30 deployer & seeder), `copy-wasm-assets.mjs` |
| [`brand-kit/`](brand-kit/) | Official `04A Aperture Monolith` SVG marks, wordmark lockups, construction blueprint, social OG assets, and design tokens (`tokens.json`) |
| [`AGENTS.md`](AGENTS.md) | Machine-readable commands and architecture invariants for auditors and coding agents |
| [`SECURITY.md`](SECURITY.md) | Cryptographic threat model, contract invariants, Soroban CPU limits, and mainnet hardening checklist |

---

## How to run

### Prerequisites
- **Node.js** `22.12+`
- **Rust** + `wasm32v1-none` target + **Stellar CLI `30.0.1`** (for contract tests, WASM builds, and SEP-58 archives)

### Start the Interactive Web App (One Command, Zero Secrets)

```bash
npm install && npm run dev
```

Open `http://localhost:5173`. The app opens on the **Opal Overview** with a live Testnet **Opal X-Ray Ledger** (`Public ledger ↔ Auditor view`) preview, then launches into the pre-funded **Opal Treasury** workspace (**Overview · Invoices · Payroll & Team · Auditor View**, `⌘K` Quick Search, slide-over settlement drawers, **Accounting Conservation Proof**, and a 1-click **Protocol 30 Inspector** toggle for contracts, CAP-84 `W…` addresses, and Grumpkin ciphertexts). Local dev serves `COOP: same-origin` + `COEP: credentialless` for multithreaded in-browser UltraHonk proving.

### Verify Everything End-to-End Against Live Protocol 30 Testnet (One Command, Zero Secrets)

```bash
npm install && npm run verify
```

With **zero environment variables**, `npm run verify` exits `0` only if all four stages succeed with real cryptography and live Testnet transactions:
1. **Rust Contract & Fuzz Suite:** Runs all 21 tests (17 unit + 4 `proptest` fuzz suites, 256 cases) in `contracts/opal-treasury-vault` covering caller authorization guards across all entrypoints, pause/cancellation/withdrawal safety, self-transfer & self-treasury rejection, `MAX_BATCH_INVOICE_IDS` (64) batch bounds, emitted events, balance conservation, no-overpayment, expiry boundaries, and shield caps.
2. **SDK Build, Strict Typecheck & Unit Tests:** Compiles, typechecks, and runs 10 unit tests on `@opal/sdk` natively on `@stellar/stellar-sdk@17.4.0` (CAP-84 `W…` codecs, 7-decimal stroop math, Grumpkin off-curve point rejection & dual-channel audit decryption, same-ledger conservation ordering, 7-day RPC retention floor clamping, relayer `HostFunction` allowlist validation, and OWASP CSV formula neutralization).
3. **Live Testnet Opal X-Ray Reconciliation & Conservation Proof:** Reads the live seeded Testnet state (`deployment.testnet.json`) and asserts that public chain data keeps amounts opaque while the read-only Opal Auditor View Key decrypts exact dual-channel totals with `$0.00` variance across both the public vault (`Collected = Operating + Shielded`) and the confidential payroll pool (`Shielded = Disbursed + Unspent Pool`).
4. **Fresh Live Protocol 30 E2E Round-Trip:** Encodes a fresh CAP-84 `W…` address → sends a raw `oUSDC_SAC.transfer` → asserts SAC `to_muxed_id` event emission → runs proofless `OpalTreasuryVault.shield_to_payroll()` → generates a real Noir UltraHonk proof → executes `confidential_transfer` on Testnet → decrypts with the Opal Auditor View Key → generates & third-party verifies a real ZK Employee Proof of Income (`disclose_recipient`).

### Environment Variables (All Optional — Zero Secrets Required)

| Variable | Required? | Purpose |
|---|---|---|
| `OPAL_RELAYER_API_KEY` | Optional | Enables gasless **OpenZeppelin Relayer Channels** submission in `npm run verify` and `/api/relay` (generate a free Testnet key at `https://channels.openzeppelin.com/testnet/gen`). When unset, Opal automatically falls back to direct Stellar Testnet RPC. |
| `OPAL_RELAYER_BASE_URL` | Optional | Relayer Channels endpoint override (defaults to `https://channels.openzeppelin.com/testnet`). |

### Reproducible Contract Build, On-Chain Metadata & Stellar Registry

```bash
npm run build:contracts
stellar contract build archive --dry-run
stellar contract info meta --id CBXHOBW5FQ5EOB5VH74IEIXIXIF6F6I2LNII5TIIROBEF3WMRTV7M25F --network testnet
stellar registry fetch-contract-id --network testnet unverified/opal-treasury-vault
```

---

## Live Protocol 30 Testnet Registry

All contracts are freshly deployed and actively verifiable on Stellar Testnet (`https://soroban-testnet.stellar.org`, `startLedger: 6347511`):

| Component | Contract ID | Notes |
|---|---|---|
| **`OpalTreasuryVault`** | [`CBXHOBW5FQ5EOB5VH74IEIXIXIF6F6I2LNII5TIIROBEF3WMRTV7M25F`](https://stellar.expert/explorer/testnet/contract/CBXHOBW5FQ5EOB5VH74IEIXIXIF6F6I2LNII5TIIROBEF3WMRTV7M25F) | Custom `soroban-sdk 30.0.0`, CAP-84 `MuxedAddress`, `MAX_BATCH_INVOICE_IDS = 64`, on-chain `contractmeta!` (`source_repo: github:eugenennamdi/Opal`), published on Stellar Registry as `unverified/opal-treasury-vault` (`v0.1.0`) |
| **Dedicated `oUSDC` SAC** | [`CB73OAF5YSHVVWCTPS7NDKCMAXGVCIQ2WE4JQ3YCZQ465C43OIC3UDPV`](https://stellar.expert/explorer/testnet/contract/CB73OAF5YSHVVWCTPS7NDKCMAXGVCIQ2WE4JQ3YCZQ465C43OIC3UDPV) | 7-decimal Testnet USDC Stellar Asset Contract (`$500,000` Customer sandbox buffer) |
| **Confidential `oUSDC` Token** | [`CBXG5LS6GX5H6LRBJHQLIJO6J5VSJ2K3X7QBUV56I3TY2ZVWDDVJ7K7D`](https://stellar.expert/explorer/testnet/contract/CBXG5LS6GX5H6LRBJHQLIJO6J5VSJ2K3X7QBUV56I3TY2ZVWDDVJ7K7D) | OpenZeppelin `CompliantTokenContract` (`sac_passthrough: false`) |
| **Allowlist Policy** | [`CDGRKNG4KDFXPPUGCMBSORVI7ZJN5A54UQLZBMGVP7KRRYQ4HPPAVJ6R`](https://stellar.expert/explorer/testnet/contract/CDGRKNG4KDFXPPUGCMBSORVI7ZJN5A54UQLZBMGVP7KRRYQ4HPPAVJ6R) | OpenZeppelin `AllowlistPolicyContract` |
| **UltraHonk Verifier** | [`CDBS5MQSTPJCEH3MKSNEFUMYMOCXZNMO4Y7VAVNIG3KQZRVF7OGLJ3IL`](https://stellar.expert/explorer/testnet/contract/CDBS5MQSTPJCEH3MKSNEFUMYMOCXZNMO4Y7VAVNIG3KQZRVF7OGLJ3IL) | Nethermind `ultrahonk-soroban-verifier`, all 6 VKs registered |
| **Auditor Registry** | [`CC4FLEE3NQS42YAFHMVZV7366KZAZYJZ7CU4CFT6QPKDT6IU2F7C3DIG`](https://stellar.expert/explorer/testnet/contract/CC4FLEE3NQS42YAFHMVZV7366KZAZYJZ7CU4CFT6QPKDT6IU2F7C3DIG) | Grumpkin auditor public key (`auditor_id = 9`) |

### Reference Seeded Testnet Transactions

| Stage | Description | Testnet Transaction |
|---|---|---|
| Raw `W…` Invoice `#1001` | `$3,500` paid directly via `oUSDC_SAC.transfer(to: W…)` | [`5ad34b90…06bff7e`](https://stellar.expert/explorer/testnet/tx/5ad34b904c23abab379f483f001e4043120d240573a14434944386bfa06bff7e) |
| Hosted Invoice `#1002` | `$6,500` paid via `OpalTreasuryVault.pay_invoice` | [`cd53dfaa…d22afe8`](https://stellar.expert/explorer/testnet/tx/cd53dfaa68305aca44498395b73223db360563568b7c18ae17a4dd1c1d22afe8) |
| Hosted Invoice `#1003` | `$5,000` paid via `OpalTreasuryVault.pay_invoice` | [`b44a8b88…88c19d1`](https://stellar.expert/explorer/testnet/tx/b44a8b8804462ae50e0b1b09e77e374357b54424fa730d447d6edb1de88c19d1) |
| Open Invoice `#1004` | `$2,400` open invoice ready for live checkout (`Due in 14d`) | [`75d2f5ad…dd98401`](https://stellar.expert/explorer/testnet/tx/75d2f5ad15f4aaa9264b5d5d9f6d3f09ed9d4920e817125018a83bb0edd98401) |
| Lump-Sum Shield Batch | `$12,000` proofless shield (`17.66M` CPU) | [`d8284956…7022a01`](https://stellar.expert/explorer/testnet/tx/d8284956ed1e40372d969e58a7cf5f46ebcaf5385ad57eedfb7c628cc7022a01) |
| Confidential Payout — Alice | Opaque `$5,500` UltraHonk transfer (`90.85M` CPU) | [`37d386d3…41d482bd`](https://stellar.expert/explorer/testnet/tx/37d386d3d16b603c8572e5024b8823d4ee18330b25b656aa81ef661641d482bd) |
| Confidential Payout — Bob | Opaque `$4,000` UltraHonk transfer (`90.87M` CPU) | [`2bcdb291…2eb88a28`](https://stellar.expert/explorer/testnet/tx/2bcdb2914fb8203bb4b137d0897ef3eeaa263cd0f4c0e964f2b9e9cf2eb88a28) |
| Confidential Payout — Charlie | Opaque `$2,500` UltraHonk transfer (`90.89M` CPU) | [`9edbb305…9b1aa529`](https://stellar.expert/explorer/testnet/tx/9edbb305b332789a239e860275da0b2794665d1eccf8fb82963e99239b1aa529) |
| Stellar Registry Publish | Published `unverified/opal-treasury-vault` (`v0.1.0`, WASM `7a40f378…6317`) | [`8691b9c9…73bccce5`](https://stellar.expert/explorer/testnet/tx/8691b9c952e8e9a5608d7c27c7e116ea66a3b6ed38598e830dccbb5673bccce5) |
| Stellar Registry Register | Registered `unverified/opal-treasury-vault` → `CBXHOBW5…M25F` | [`bdaa2e89…2fc1176f`](https://stellar.expert/explorer/testnet/tx/bdaa2e89e9ac08c4b3cfe20cbbd6e14553bcf46a9abb02c99c4dd0b12fc1176f) |

---

## Measured Protocol 30 Benchmarks

| Operation | Measured Live Value |
|---|---|
| Raw `oUSDC_SAC.transfer` → CAP-84 `W…` | `0.25M` CPU |
| Hosted `OpalTreasuryVault::pay_invoice` → `W…` | `0.87M` CPU |
| Proofless `OpalTreasuryVault::shield_to_payroll` | `14.89M–25.20M` CPU |
| `ConfidentialToken::confidential_transfer` (Ed25519) | `90.8M–100.2M` CPU |
| Browser Chrome WASM UltraHonk (`transfer` cold / warm, desktop 6 threads) | `3.88s` / `2.77s` |
| Browser Chrome WASM ZK Proof of Income (`disclose_recipient`, desktop 6 threads) | `2.02s–2.71s` prove / `0.42s–1.99s` live RPC verify |

---

## What Is Finished vs. Testnet Scope

We follow strict engineering honesty: nothing in Opal uses mocked cryptography, fake proofs, or hardcoded balances. Here is the exact boundary between what runs live today and what remains scoped for Testnet:

| Capability | Status | Details |
|---|---|---|
| CAP-84 `W…` muxed invoicing (raw SAC + hosted vault) | **Live on Testnet** | Single `OpalTreasuryVault` contract, deterministic `W…` derivation, expiry/cancel/no-overpayment guards, live SAC balance reconciliation |
| Proofless lump-sum shielding (`shield_to_payroll`) | **Live on Testnet** | Nested `authorize_as_current_contract` deposit into OpenZeppelin `CompliantToken`, bounded to 64 invoice references per batch |
| Browser WASM Noir UltraHonk confidential payouts & cash-outs | **Live on Testnet** | Real Grumpkin Pedersen commitments + UltraHonk proofs generated in browser WASM (`@aztec/bb.js@0.87.0`) and verified on-chain |
| Read-only Auditor View Key + Accounting Conservation Proof + CSV | **Live on Testnet** | Dual-channel Grumpkin decryption, `$0.00` public & confidential conservation checks, on-chain `AllowlistPolicyContract` anchor, CSV export |
| Employee ZK Proof of Income (`disclose_recipient`) + 3rd-party verifier | **Live on Testnet** | Portable off-chain ZK proof verified against live Stellar RPC state & pinned VK, including 1-byte tamper forgery rejection |
| Gasless OpenZeppelin Relayer Channels (`/api/relay`) | **Live when `OPAL_RELAYER_API_KEY` set** | Contract-allowlisted `{ func, auth }` proxy for hosted demo; zero-secret local clones (`npm run dev` / `npm run verify`) automatically fall back to direct Testnet RPC |
| Interactive Sandbox demo keys | **Testnet-only demo scope** | Pre-funded public Testnet-only sandbox actors (`deployment.testnet.json`) let judges test end-to-end immediately with zero wallet setup |
| Historical RPC event retention (`~7 days` on public Testnet RPC) | **Gracefully handled** | `resolveSafeStartLedger` clamps `startLedger` to `oldestLedger + 1` so queries never crash; Mainnet production pairs with an archival event indexer (e.g., Galexie / Mercury) |
| Key custody & independent audit | **Pre-Mainnet scope** | Mainnet production requires hardware/KMS-backed confidential key custody, multi-sig admin policies on `OpalTreasuryVault`, and an independent smart-contract security audit |

---

## Scope, Security & Attribution

- **Security & Mainnet Hardening:** See [`SECURITY.md`](SECURITY.md) for the exact confidentiality vs. anonymity boundary, smart contract invariants, Soroban CPU ceiling guidance, and pre-Mainnet checklist.
- **What Was Built During Stellar Hacks: Full Orbit (Dec 14–27, 2026) vs. Upstream Primitives:**
  - **Built for Full Orbit:** Custom `OpalTreasuryVault` (`soroban-sdk 30.0.0`) Rust contract + 256-case `proptest` fuzz suite, CAP-84 `W…` codec & SAC `to_muxed_id` reconciler, native `@stellar/stellar-sdk@17.4.0` port of the confidential chain layer, contract-allowlisted dual-mode OpenZeppelin Relayer Channels transport, Auditor X-Ray & Accounting Conservation engine (`$0.00` public + confidential reconciliation & OWASP CSV export), browser WASM prover pool, full React 19 treasury/invoicing/payroll/auditor web app, and `npm run verify` E2E suite.
  - **Upstream MIT Primitives Used:** Grumpkin/Poseidon2/Noir UltraHonk crypto core and pinned circuits from [`brozorec/stellar-confidential-token-sdk`](https://github.com/brozorec/stellar-confidential-token-sdk) and on-chain `CompliantTokenContract` / `AllowlistPolicyContract` from [`OpenZeppelin/stellar-contracts`](https://github.com/OpenZeppelin/stellar-contracts) (documented in [`packages/opal-sdk/src/confidential-core/UPSTREAM.md`](packages/opal-sdk/src/confidential-core/UPSTREAM.md)).
- **License:** [MIT](LICENSE)
