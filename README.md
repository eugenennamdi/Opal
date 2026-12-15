# Vire

**Confidential Business Treasury & Protocol 30 Muxed Invoicing Infrastructure on Stellar.**

[![CI](https://github.com/eugenennamdi/Vire/actions/workflows/ci.yml/badge.svg)](https://github.com/eugenennamdi/Vire/actions/workflows/ci.yml)
[![Stellar Protocol 30](https://img.shields.io/badge/Stellar-Protocol%2030%20%22Bell%22-111111)](https://developers.stellar.org/docs/networks/software-versions)
[![Soroban SDK](https://img.shields.io/badge/soroban--sdk-30.0.0-1f6c9f)](https://crates.io/crates/soroban-sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-346538.svg)](LICENSE)

> **Businesses collect invoices on unique Stellar addresses and pay teams privately—with auditor view keys.**

Vire is open-source treasury, invoicing, and compliant confidential-payout infrastructure built natively on **Stellar Protocol 30 ("Bell")**. It bridges **CAP-84 muxed contract addresses (`W…`)**, **OpenZeppelin Confidential Tokens** (Grumpkin Pedersen commitments + client-side Noir UltraHonk proofs verified on-chain), **OpenZeppelin Smart Account Kit (`v0.8.0` WebAuthn Passkeys)**, and **OpenZeppelin Relayer Channels** into a single closed-loop commercial settlement pipeline—with zero backend database.

---

## Architecture

```mermaid
flowchart LR
  C1["Customer Wallet<br/>Raw SAC.transfer(to: W_1001)"] --> V["VireTreasuryVault (C...)<br/>Single Protocol 30 Contract<br/>Millions of CAP-84 W... Addresses"]
  C2["Hosted Checkout<br/>pay_invoice(to: W_1002)"] --> V
  V -->|"Proofless Lump-Sum Shield<br/>authorize_as_current_contract<br/>Live SAC Balance Check"| CT["Confidential vUSDC<br/>OpenZeppelin CompliantToken<br/>UltraHonk On-Chain Verifier"]
  CT -->|"Client-Side Noir UltraHonk<br/>Encrypted Balances & Amounts"| E["Team & Vendor Payouts<br/>Alice / Bob / Charlie"]
  CT -.->|"Read-Only Grumpkin View Key<br/>Dual-Channel Decryption"| A["Auditor Portal & X-Ray<br/>Zero Spend Authority"]
  E -.->|"Off-Chain ZK Receipt<br/>disclose_recipient"| B["Landlord / Bank Verifier<br/>Pinned to Live Chain State"]
```

### Core Primitives

1. **One Contract, Unlimited Deposit Addresses (`CAP-84 W…` Muxed Invoicing)**
   - A business deploys a single [`VireTreasuryVault`](contracts/vire-vault/src/lib.rs) (`C…`). Every customer invoice derives a deterministic Protocol 30 muxed contract address `W… = (C_vault, u64 invoice_id)` with zero per-invoice contract deploys.
   - Customers settle via **either** raw universal `vUSDC_SAC.transfer(to: W…)` from any Stellar wallet **or** hosted `VireTreasuryVault::pay_invoice` with on-chain expiry and no-overpayment guards.

2. **Pooled Proofless Shielding (`VireTreasuryVault::shield_to_payroll`)**
   - Multiple invoices accumulate inside the single vault before a lump-sum payroll budget is shielded prooflessly into **OpenZeppelin Confidential vUSDC** via scoped `env.authorize_as_current_contract`, preventing 1:1 invoice-to-salary correlation leaks.
   - Reconciles against live `token::Client::balance(&self_addr)` so passive raw `W…` transfers and hosted invoice calls never desync vault solvency.

3. **Private Outbound Payroll (Browser WASM Noir UltraHonk)**
   - Payroll and supplier payouts execute with **encrypted balances and encrypted transfer amounts**. Proofs are generated client-side in browser WASM (`@aztec/bb.js@0.87.0` + `@noir-lang/noir_js` under `COOP`/`COEP` multithreading, `2.7s–3.9s`) and verified natively on-chain by `ultrahonk-soroban-verifier`.
   - Zero-database wallet state reconstructs private balances strictly from Soroban RPC events (`StateEngine`).

4. **Two-Sided Selective Compliance**
   - **Company Auditor Portal & X-Ray Ledger:** Toggle live between **Public Chain View** (raw on-chain ciphertexts `r_e`, `v_tilde`, `v_aud_s`) and **Auditor View** (scoped read-only `auditor_id` view key decrypting every payout and post-balance with dual-channel circuit agreement + CSV export).
   - **Employee Proof of Income (`disclose_recipient`):** Employees generate portable off-chain ZK UltraHonk receipts proving an exact salary payment to a landlord or lender—verified directly against live Stellar RPC state without revealing coworkers or total balances.

5. **Gasless Passkey UX with Zero-Key Local Fallback**
   - Dual-mode transport ([`transport.ts`](packages/vire-sdk/src/transport.ts)) submits gaslessly via **OpenZeppelin Relayer Channels** when `OZ_RELAYER_API_KEY` is configured and transparently falls back to direct Testnet RPC when running locally with zero `.env` secrets.

---

## Repository Structure

| Path | Description |
|---|---|
| [`contracts/vire-vault/`](contracts/vire-vault/) | `soroban-sdk 30.0.0` Rust contract (`VireTreasuryVault`), 5 unit tests + 4 `proptest` fuzz invariants (256 randomized cases), `wasm32v1-none` release target |
| [`packages/vire-sdk/`](packages/vire-sdk/) | Unified Protocol 30 TypeScript SDK natively on `@stellar/stellar-sdk@17.4.0` (`muxed.ts`, `vault.ts`, `confidential-ops.ts`, `transport.ts`, `reconcile.ts`, `passkey.ts`, Noir circuits & VKs) |
| [`apps/web/`](apps/web/) | React 19 + Vite web application with COOP/COEP browser WASM prover, 4-role interactive Testnet sandbox, Passkey Smart Account modal, and `/api/relay` serverless proxy |
| [`scripts/`](scripts/) | `verify.mjs` (1-command full-stack live Testnet verifier), `deploy-testnet.mjs` (full Protocol 30 deployer & seeder), `copy-wasm-assets.mjs` |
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
1. **Rust Contract & Fuzz Suite:** Runs all 9 tests in `contracts/vire-vault` including 256 `proptest` fuzz cases covering balance conservation, no-overpayment, expiry boundaries, and shield caps.
2. **SDK Build & Strict Typecheck:** Compiles and typechecks `@vire/sdk` natively on `@stellar/stellar-sdk@17.4.0`.
3. **Live Testnet X-Ray Reconciliation:** Reads the live seeded Testnet state (`deployment.testnet.json`) and asserts that public chain data hides amounts while the read-only Auditor View Key decrypts exact dual-channel totals.
4. **Fresh Live Protocol 30 E2E Round-Trip:** Encodes a fresh CAP-84 `W…` address → sends a raw `vUSDC_SAC.transfer` → asserts SAC `to_muxed_id` event emission → runs proofless `VireTreasuryVault.shield_to_payroll()` → generates a real Noir UltraHonk proof → executes `confidential_transfer` on Testnet → decrypts with the Auditor View Key → generates & third-party verifies a real ZK Employee Proof of Income (`disclose_recipient`).

### Run the Interactive Web App Locally

```bash
npm run dev
```

Open `http://localhost:5173`. The app opens on the **Product Overview** with a live Testnet **Public view ↔ Accountant view** payroll preview, then launches into the pre-funded **Live Protocol 30 Testnet Workspace** (**Overview · Invoices · Payroll & Team · Accountant**, `⌘K` Quick Search, slide-over settlement drawers, and a 1-click **Protocol 30 Inspector** toggle for contracts, CAP-84 `W…` addresses, and Grumpkin ciphertexts). Local dev serves `COOP: same-origin` + `COEP: credentialless` for multithreaded in-browser UltraHonk proving.

*(Optional gasless Relayer mode: copy `.env.example` to `.env` and set `OZ_RELAYER_API_KEY` from `https://channels.openzeppelin.com/testnet/gen` to route transactions through OpenZeppelin Relayer Channels.)*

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
| **`VireTreasuryVault`** | [`CCZC2ATJU2UKOBUU5FYWUWGQKWOAPHLF5I7Q74TEVEUZ57BL7CKKDNJP`](https://stellar.expert/explorer/testnet/contract/CCZC2ATJU2UKOBUU5FYWUWGQKWOAPHLF5I7Q74TEVEUZ57BL7CKKDNJP) | Custom `soroban-sdk 30.0.0`, CAP-84 `MuxedAddress`, proofless shield bridge |
| **Dedicated `vUSDC` SAC** | [`CCEHUANHACYYEF654Y63Z7Q2U3MANJYPX54PJLELFDH6IPHB274RIIHG`](https://stellar.expert/explorer/testnet/contract/CCEHUANHACYYEF654Y63Z7Q2U3MANJYPX54PJLELFDH6IPHB274RIIHG) | 7-decimal Testnet USDC Stellar Asset Contract |
| **Confidential `vUSDC` Token** | [`CA7C5KGGD524S2B7B6ZVPOUAB4PCCOCCDBFZYYYTF3MJPPRYMLO7UENV`](https://stellar.expert/explorer/testnet/contract/CA7C5KGGD524S2B7B6ZVPOUAB4PCCOCCDBFZYYYTF3MJPPRYMLO7UENV) | OpenZeppelin `CompliantTokenContract` (`sac_passthrough: false`) |
| **Allowlist Policy** | [`CAUWY4MRCRTPTMBM4PS3HBROUFZCI5CRWHXYISCLJCLV54FBWTNWQX24`](https://stellar.expert/explorer/testnet/contract/CAUWY4MRCRTPTMBM4PS3HBROUFZCI5CRWHXYISCLJCLV54FBWTNWQX24) | OpenZeppelin `AllowlistPolicyContract` |
| **UltraHonk Verifier** | [`CDBS5MQSTPJCEH3MKSNEFUMYMOCXZNMO4Y7VAVNIG3KQZRVF7OGLJ3IL`](https://stellar.expert/explorer/testnet/contract/CDBS5MQSTPJCEH3MKSNEFUMYMOCXZNMO4Y7VAVNIG3KQZRVF7OGLJ3IL) | Nethermind `ultrahonk-soroban-verifier`, all 6 VKs registered |
| **Auditor Registry** | [`CC4FLEE3NQS42YAFHMVZV7366KZAZYJZ7CU4CFT6QPKDT6IU2F7C3DIG`](https://stellar.expert/explorer/testnet/contract/CC4FLEE3NQS42YAFHMVZV7366KZAZYJZ7CU4CFT6QPKDT6IU2F7C3DIG) | Grumpkin auditor public key (`auditor_id = 7`) |

### Reference Seeded Testnet Transactions

| Stage | Description | Testnet Transaction |
|---|---|---|
| Raw `W…` Invoice `#1001` | `$3,500` paid directly via `vUSDC_SAC.transfer(to: W…)` | [`d0c15bb1…99f398`](https://stellar.expert/explorer/testnet/tx/d0c15bb1aa15cd2ea7c8ed1730feeb2d16e96e20d8ef7c5c8713eab70799f398) |
| Hosted Invoice `#1002` | `$6,500` paid via `VireTreasuryVault.pay_invoice` | [`aa26895c…6928b6`](https://stellar.expert/explorer/testnet/tx/aa26895cf44cfaf70e2350ef830b06e4d92b57bb22795d529bc889a7496928b6) |
| Hosted Invoice `#1003` | `$5,000` paid via `VireTreasuryVault.pay_invoice` | [`59dae00b…ae2cb`](https://stellar.expert/explorer/testnet/tx/59dae00b9b0396b0d7e1d32a7ca0c9773949076defe99b7d2fa2a08a162ae2cb) |
| Lump-Sum Shield Batch | `$12,000` proofless shield (`17.66M` CPU) | [`93815194…ba7a77`](https://stellar.expert/explorer/testnet/tx/93815194252155a73afa63aa14350608438c1341fe44dc38a7ed719a54ba7a77) |
| Confidential Payout — Alice | Encrypted `$5,500` UltraHonk transfer (`90.81M` CPU) | [`4c205f67…af11eb`](https://stellar.expert/explorer/testnet/tx/4c205f679a7816ac48382e2a16f30c0931d28a8d6d59f3d7f6a28414e5af11eb) |
| Confidential Payout — Bob | Encrypted `$4,000` UltraHonk transfer (`90.84M` CPU) | [`1310b375…479ba2`](https://stellar.expert/explorer/testnet/tx/1310b3753aea506318e9e2a5f0e415d7128e3bde73582a559a227f090f479ba2) |
| Confidential Payout — Charlie | Encrypted `$2,500` UltraHonk transfer (`90.80M` CPU) | [`95c8459b…ba1ff2`](https://stellar.expert/explorer/testnet/tx/95c8459b9e798508665166316b7af9c4e1ae5c0880ecacc9ad5dd46d5aba1ff2) |

---

## Measured Protocol 30 Benchmarks

| Operation | Measured Live Value |
|---|---|
| Raw `vUSDC_SAC.transfer` → CAP-84 `W…` | `0.25M` CPU |
| Hosted `VireTreasuryVault::pay_invoice` → `W…` | `0.87M` CPU |
| Proofless `VireTreasuryVault::shield_to_payroll` | `14.89M` CPU |
| `ConfidentialToken::confidential_transfer` (Ed25519) | `90.8M–91.2M` CPU |
| `ConfidentialToken::confidential_transfer` (WebAuthn P-256 Passkey SA + OZ Relayer) | `97.26M / 100M` CPU (confirmed on Testnet) |
| Browser Chrome WASM UltraHonk (`transfer` cold / warm, 6 threads) | `3.88s` / `2.77s` |
| Browser Chrome WASM ZK Proof of Income (`disclose_recipient`) | `2.27s–5.78s` prove / `0.42s–2.78s` live RPC verify |

---

## Scope, Security & Attribution

- **Security & Mainnet Hardening:** See [`SECURITY.md`](SECURITY.md) for the exact confidentiality vs. anonymity boundary, smart contract invariants, Soroban CPU ceiling guidance, and pre-Mainnet checklist.
- **Upstream Attribution:** `@vire/sdk` builds on the MIT-licensed Grumpkin/Poseidon2/UltraHonk crypto core and pinned circuits from [`brozorec/stellar-confidential-token-sdk`](https://github.com/brozorec/stellar-confidential-token-sdk) and [`OpenZeppelin/stellar-contracts`](https://github.com/OpenZeppelin/stellar-contracts) (see [`packages/vire-sdk/src/confidential-core/UPSTREAM.md`](packages/vire-sdk/src/confidential-core/UPSTREAM.md)), ported natively onto `@stellar/stellar-sdk@17.4.0`.
- **Origin:** Built from scratch during Dec 14–29, 2026 for **Stellar Hacks: Full Orbit** on Protocol 30 Testnet.
- **License:** [MIT](LICENSE)
