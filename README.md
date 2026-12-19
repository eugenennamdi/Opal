# Opal

**Opaque on the public Stellar ledger, crystal-clear with the right view key.**

[![CI](https://github.com/eugenennamdi/opal/actions/workflows/ci.yml/badge.svg)](https://github.com/eugenennamdi/opal/actions/workflows/ci.yml)
[![Stellar Protocol 30](https://img.shields.io/badge/Stellar-Protocol%2030%20%22Bell%22-111111)](https://developers.stellar.org/docs/networks/software-versions)
[![Soroban SDK](https://img.shields.io/badge/soroban--sdk-30.0.0-1f6c9f)](https://crates.io/crates/soroban-sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-346538.svg)](LICENSE)

> **Opal lets businesses collect invoices on unique Stellar addresses and pay teams privately—with built-in auditor view keys and employee proof-of-income.**

Opal is open-source confidential business treasury, muxed invoicing, and compliant payroll infrastructure built natively on **Stellar Protocol 30 ("Bell")**. It unites **CAP-84 muxed contract addresses (`W…`)**, **OpenZeppelin Confidential Tokens** (Grumpkin Pedersen commitments + client-side Noir UltraHonk proofs verified on-chain), **OpenZeppelin Smart Account Kit (`v0.8.0` WebAuthn Passkeys)**, and **OpenZeppelin Relayer Channels** into a single closed-loop commercial settlement pipeline—with zero backend database.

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
   - **Opal X-Ray Ledger & Auditor View:** Toggle live between **Public Ledger** (opaque on-chain ciphertexts `r_e`, `v_tilde`, `v_aud_s`) and **Opal Auditor View** (scoped read-only `auditor_id` view key decrypting every payout and post-balance with dual-channel circuit agreement + CSV export).
   - **Employee Proof of Income (`disclose_recipient`):** Employees generate portable off-chain ZK UltraHonk receipts proving an exact salary payment to a landlord or lender—verified directly against live Stellar RPC state without revealing coworkers or total balances.

5. **Gasless Passkey UX with Zero-Key Local Fallback**
   - Dual-mode transport ([`transport.ts`](packages/opal-sdk/src/transport.ts)) submits gaslessly via **OpenZeppelin Relayer Channels** when `OPAL_RELAYER_API_KEY` is configured and transparently falls back to direct Testnet RPC when running locally with zero `.env` secrets.

---

## Repository Structure

| Path | Description |
|---|---|
| [`contracts/opal-treasury-vault/`](contracts/opal-treasury-vault/) | `soroban-sdk 30.0.0` Rust contract (`OpalTreasuryVault`), 7 unit tests + 4 `proptest` fuzz invariants (256 randomized cases), `wasm32v1-none` release target |
| [`packages/opal-sdk/`](packages/opal-sdk/) | Unified Protocol 30 TypeScript SDK natively on `@stellar/stellar-sdk@17.4.0` (`muxed.ts`, `vault.ts`, `confidential-ops.ts`, `transport.ts`, `reconcile.ts`, `passkey.ts`, Noir circuits & VKs) + `node:test` unit suite |
| [`apps/web/`](apps/web/) | React 19 + Vite web application with COOP/COEP browser WASM prover, interactive Testnet sandbox, Opal X-Ray Ledger, Passkey Smart Account modal, and `/api/relay` serverless proxy |
| [`scripts/`](scripts/) | `verify.mjs` (1-command full-stack live Testnet verifier), `deploy-testnet.mjs` (full Protocol 30 deployer & seeder), `copy-wasm-assets.mjs` |
| [`brand-kit/`](brand-kit/) | Official `04A Aperture Monolith` SVG marks, wordmark lockups, construction blueprint, social OG assets, and design tokens (`tokens.json`) |
| [`AGENTS.md`](AGENTS.md) | Machine-readable commands and architecture invariants for auditors and coding agents |
| [`SECURITY.md`](SECURITY.md) | Cryptographic threat model, contract invariants, Soroban CPU limits, and mainnet hardening checklist |

---

## Quickstart & One-Command Verification (Zero Secrets Required)

### Prerequisites
- **Node.js** `22.12+`
- **Rust** + `wasm32v1-none` target + **Stellar CLI `30.0.1`** (for contract tests, WASM builds, and SEP-58 archives)

### Verify Everything End-to-End Against Live Protocol 30 Testnet

```bash
npm install
npm run verify
```

With **zero environment variables**, `npm run verify` exits `0` only if all four stages succeed with real cryptography and live Testnet transactions:
1. **Rust Contract & Fuzz Suite:** Runs all 11 tests (7 unit + 4 `proptest` fuzz suites, 256 cases) in `contracts/opal-treasury-vault` covering authorization guards, cancellation, public withdrawal, balance conservation, no-overpayment, expiry boundaries, and shield caps.
2. **SDK Build, Strict Typecheck & Unit Tests:** Compiles, typechecks, and runs 6 unit tests on `@opal/sdk` natively on `@stellar/stellar-sdk@17.4.0` (CAP-84 `W…` codecs, 7-decimal stroop math, Grumpkin dual-channel audit decryption, wrong-key rejection, CSV escaping).
3. **Live Testnet Opal X-Ray Reconciliation:** Reads the live seeded Testnet state (`deployment.testnet.json`) and asserts that public chain data keeps amounts opaque while the read-only Opal Auditor View Key decrypts exact dual-channel totals.
4. **Fresh Live Protocol 30 E2E Round-Trip:** Encodes a fresh CAP-84 `W…` address → sends a raw `oUSDC_SAC.transfer` → asserts SAC `to_muxed_id` event emission → runs proofless `OpalTreasuryVault.shield_to_payroll()` → generates a real Noir UltraHonk proof → executes `confidential_transfer` on Testnet → decrypts with the Opal Auditor View Key → generates & third-party verifies a real ZK Employee Proof of Income (`disclose_recipient`).

### Run the Interactive Web App Locally

```bash
npm run dev
```

Open `http://localhost:5173`. The app opens on the **Opal Overview** with a live Testnet **Opal X-Ray Ledger** (`Public ledger ↔ Auditor view`) preview, then launches into the pre-funded **Opal Treasury** workspace (**Overview · Invoices · Payroll & Team · Auditor View**, `⌘K` Quick Search, slide-over settlement drawers, and a 1-click **Protocol 30 Inspector** toggle for contracts, CAP-84 `W…` addresses, and Grumpkin ciphertexts). Local dev serves `COOP: same-origin` + `COEP: credentialless` for multithreaded in-browser UltraHonk proving.

*(Optional gasless Relayer mode: copy `.env.example` to `.env` and set `OPAL_RELAYER_API_KEY` from `https://channels.openzeppelin.com/testnet/gen` to route transactions through OpenZeppelin Relayer Channels.)*

### Reproducible Contract Build & SEP-58 Source Archive

```bash
npm run build:contracts
stellar contract build archive --dry-run
```

---

## Live Protocol 30 Testnet Registry

All contracts are deployed and actively verifiable on Stellar Testnet (`https://soroban-testnet.stellar.org`):

| Component | Contract ID | Notes |
|---|---|---|
| **`OpalTreasuryVault`** | [`CAYYVFH6U35WGUJ753BNWPOVPAQLYI65CT35TITD2UP3MF2KPGJCETUW`](https://stellar.expert/explorer/testnet/contract/CAYYVFH6U35WGUJ753BNWPOVPAQLYI65CT35TITD2UP3MF2KPGJCETUW) | Custom `soroban-sdk 30.0.0`, CAP-84 `MuxedAddress`, proofless shield bridge |
| **Dedicated `oUSDC` SAC** | [`CCELHSH6ME6WZ4LKGKEYWFAHURG27INMKKQPXYKRULWQREM7EQKET24Y`](https://stellar.expert/explorer/testnet/contract/CCELHSH6ME6WZ4LKGKEYWFAHURG27INMKKQPXYKRULWQREM7EQKET24Y) | 7-decimal Testnet USDC Stellar Asset Contract |
| **Confidential `oUSDC` Token** | [`CCVAQSL4JSFFFWFPOEYWRYDFAAF7P3LHUVQGHZ6MAM66MXHVOA53HKXZ`](https://stellar.expert/explorer/testnet/contract/CCVAQSL4JSFFFWFPOEYWRYDFAAF7P3LHUVQGHZ6MAM66MXHVOA53HKXZ) | OpenZeppelin `CompliantTokenContract` (`sac_passthrough: false`) |
| **Allowlist Policy** | [`CCG4SQNFVC7RZUXQ4XGARWTO5PHIBR6J5IEOWKKXPERRRA6WUEBLPJ4Z`](https://stellar.expert/explorer/testnet/contract/CCG4SQNFVC7RZUXQ4XGARWTO5PHIBR6J5IEOWKKXPERRRA6WUEBLPJ4Z) | OpenZeppelin `AllowlistPolicyContract` |
| **UltraHonk Verifier** | [`CDBS5MQSTPJCEH3MKSNEFUMYMOCXZNMO4Y7VAVNIG3KQZRVF7OGLJ3IL`](https://stellar.expert/explorer/testnet/contract/CDBS5MQSTPJCEH3MKSNEFUMYMOCXZNMO4Y7VAVNIG3KQZRVF7OGLJ3IL) | Nethermind `ultrahonk-soroban-verifier`, all 6 VKs registered |
| **Auditor Registry** | [`CC4FLEE3NQS42YAFHMVZV7366KZAZYJZ7CU4CFT6QPKDT6IU2F7C3DIG`](https://stellar.expert/explorer/testnet/contract/CC4FLEE3NQS42YAFHMVZV7366KZAZYJZ7CU4CFT6QPKDT6IU2F7C3DIG) | Grumpkin auditor public key (`auditor_id = 8`) |

### Reference Seeded Testnet Transactions

| Stage | Description | Testnet Transaction |
|---|---|---|
| Raw `W…` Invoice `#1001` | `$3,500` paid directly via `oUSDC_SAC.transfer(to: W…)` | [`7fab2ec2…df6b7d`](https://stellar.expert/explorer/testnet/tx/7fab2ec27ff98cc2577d70d0a28a63cb2c057fab5ab0c0b78b4d904d06df6b7d) |
| Hosted Invoice `#1002` | `$6,500` paid via `OpalTreasuryVault.pay_invoice` | [`e1f58c75…59f38b2`](https://stellar.expert/explorer/testnet/tx/e1f58c756025730de52e9c7a3d6030019b024aa9385b5e101d0c23eba59f38b2) |
| Hosted Invoice `#1003` | `$5,000` paid via `OpalTreasuryVault.pay_invoice` | [`24ab5392…28c0ba`](https://stellar.expert/explorer/testnet/tx/24ab5392de87a40dde4f978d0d761f631a35aa09332591c22ab48b7bb828c0ba) |
| Open Invoice `#1004` | `$2,400` open invoice ready for live checkout (`Due in 14d`) | [`8131436c…74ba7`](https://stellar.expert/explorer/testnet/tx/8131436ce24e731bbb2cbcef14285ce9116a62398cbfaede47e7eba32ed74ba7) |
| Lump-Sum Shield Batch | `$12,000` proofless shield (`17.65M` CPU) | [`23b473fa…473082`](https://stellar.expert/explorer/testnet/tx/23b473fa0cf97114f14c0d2fd0df9299cae65cb03c0afa7840d6f50781473082) |
| Confidential Payout — Alice | Opaque `$5,500` UltraHonk transfer (`90.88M` CPU) | [`d5f12301…907f51`](https://stellar.expert/explorer/testnet/tx/d5f12301d5bb7b5ab1ee818c9c15d360d953e21152ab44078a5e7f8d11907f51) |
| Confidential Payout — Bob | Opaque `$4,000` UltraHonk transfer (`90.86M` CPU) | [`e59c24ab…5857d7`](https://stellar.expert/explorer/testnet/tx/e59c24ab5e05497bcadf73b32f02de51ffb108723fad4856e58d643d935857d7) |
| Confidential Payout — Charlie | Opaque `$2,500` UltraHonk transfer (`90.84M` CPU) | [`64677603…32b668`](https://stellar.expert/explorer/testnet/tx/64677603c27dee9906b0f7262150fffc1712147d8c1eb28b62fd32fc5d32b668) |

---

## Measured Protocol 30 Benchmarks

| Operation | Measured Live Value |
|---|---|
| Raw `oUSDC_SAC.transfer` → CAP-84 `W…` | `0.25M` CPU |
| Hosted `OpalTreasuryVault::pay_invoice` → `W…` | `0.87M` CPU |
| Proofless `OpalTreasuryVault::shield_to_payroll` | `14.89M–17.65M` CPU |
| `ConfidentialToken::confidential_transfer` (Ed25519) | `90.8M–91.2M` CPU |
| `ConfidentialToken::confidential_transfer` (WebAuthn P-256 Passkey SA + OZ Relayer) | `97.26M / 100M` CPU (confirmed on Testnet) |
| Browser Chrome WASM UltraHonk (`transfer` cold / warm, 6 threads) | `3.88s` / `2.77s` |
| Browser Chrome WASM ZK Proof of Income (`disclose_recipient`) | `2.02s–5.78s` prove / `0.42s–2.78s` live RPC verify |

---

## Scope, Security & Attribution

- **Security & Mainnet Hardening:** See [`SECURITY.md`](SECURITY.md) for the exact confidentiality vs. anonymity boundary, smart contract invariants, Soroban CPU ceiling guidance, and pre-Mainnet checklist.
- **Upstream Attribution:** `@opal/sdk` builds on the MIT-licensed Grumpkin/Poseidon2/UltraHonk crypto core and pinned circuits from [`brozorec/stellar-confidential-token-sdk`](https://github.com/brozorec/stellar-confidential-token-sdk) and [`OpenZeppelin/stellar-contracts`](https://github.com/OpenZeppelin/stellar-contracts) (see [`packages/opal-sdk/src/confidential-core/UPSTREAM.md`](packages/opal-sdk/src/confidential-core/UPSTREAM.md)), ported natively onto `@stellar/stellar-sdk@17.4.0`.
- **Origin:** Built from scratch during Dec 14–29, 2026 for **Stellar Hacks: Full Orbit** on Protocol 30 Testnet.
- **License:** [MIT](LICENSE)
