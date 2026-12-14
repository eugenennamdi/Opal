# Vire — Confidential Business Payouts & Muxed Invoicing on Stellar

> **Businesses collect invoices on unique Stellar addresses and pay teams privately—with auditor view keys.**

Built from scratch for **Stellar Hacks: Full Orbit (Dec 14–29, 2026)** on **Stellar Protocol 30 ("Bell") Testnet** using `soroban-sdk 30.0.0`, `stellar-cli 30.0.1`, `@stellar/stellar-sdk 17.4.0`, OpenZeppelin Confidential Tokens (Grumpkin Pedersen commitments + Noir UltraHonk proofs), Protocol 30 CAP-84 muxed contract addresses (`W…`), OpenZeppelin Smart Account Kit (`v0.8.0`), and OpenZeppelin Relayer Channels.

---

## Why Vire Exists

Businesses want instant stablecoin invoicing and global payroll on Stellar, but **public blockchains leak revenue, supplier margins, and employee salaries to coworkers and competitors**—while accountants still require penny-accurate reconciliation and employees still need verifiable proof of income.

Vire solves this as **one closed-loop Protocol 30 treasury pipeline**:

1. **Public, Zero-Friction Invoicing (`CAP-84 W…` Muxed Contract Addresses):** A business deploys **one** `VireTreasuryVault` contract (`C…`). Every customer invoice gets a unique Protocol 30 `W…` deposit address (`C_vault + u64 invoice_id`) with zero per-invoice deploys. Customers pay via **either** raw universal `vUSDC_SAC.transfer(to: W…)` from any wallet **or** hosted `VireVault.pay_invoice(from, to: W…, amount)` with on-chain expiry and no-overpayment guards.
2. **Pooled Proofless Shielding (`VireTreasuryVault.shield_to_payroll`):** Rather than leaking 1:1 invoice-to-salary correlations, multiple invoices pool inside the single vault. The business shields a lump-sum payroll budget prooflessly into **OpenZeppelin Confidential vUSDC** via `env.authorize_as_current_contract`—reconciling against live SAC balance so raw `W…` transfers and hosted payments never desync.
3. **Private Outbound Payroll (`OpenZeppelin Confidential Tokens` + Browser UltraHonk):** Payroll and vendor payouts execute with **encrypted balances and encrypted amounts** via client-side Noir UltraHonk proofs generated in browser WASM (`~2.7s–3.9s`) and verified natively on-chain by `ultrahonk-soroban-verifier`.
4. **Two-Sided Selective Compliance (Zero Database):**
   * **Company Auditor Portal & X-Ray Ledger:** Toggle live between **Public Chain View** (actual raw Testnet ciphertexts visible on Stellar Expert) and **Auditor View** (scoped read-only `auditor_id` view key decrypting every payout and post-balance with dual-channel circuit agreement + CSV export, zero spend authority).
   * **Employee "Proof of Income" (ZK Selective Disclosure):** Employees generate a verifiable off-chain ZK UltraHonk receipt (`disclose_recipient`, `~2.2s` prove / `~420ms` verify) proving an exact salary payment to a landlord or bank without exposing coworkers or total balance.

---

## How to Run (Zero Secrets Required)

### Prerequisites
- **Node.js** `22.12+` (tested on `v24.18.0`)
- **Rust** + `wasm32v1-none` target + **Stellar CLI `30.0.1`** (for running Rust contract tests & WASM builds)

### One-Command Full Verification (Contracts + Proptest Fuzzing + Live Protocol 30 Testnet E2E)

```bash
npm install
npm run verify
```

With **zero `.env` secrets**, `npm run verify` runs:
1. All **9 Rust tests** on `contracts/vire-vault` including **4 `proptest` fuzz invariants (256 randomized cases)** covering balance conservation across raw `W…` + hosted payments, no-overpayment, expiry boundaries, and shield upper bounds.
2. Strict TypeScript build & typecheck of `@vire/sdk` natively on `@stellar/stellar-sdk@17.4.0`.
3. Live Protocol 30 Testnet X-Ray reconciliation of the seeded `$15,000` pooled-invoice → `$12,000` split-payroll history.
4. A **fresh live Protocol 30 Testnet E2E round-trip**: derives a new CAP-84 `W…` address → pays via raw `vUSDC_SAC.transfer` → confirms `to_muxed_id` in SAC events → calls proofless `VireTreasuryVault.shield_to_payroll()` → generates a **real UltraHonk proof** → submits `confidential_transfer` → confirms public chain hides amount → decrypts exact payout with the read-only **Auditor View Key** → generates & cryptographically verifies a **real ZK Employee Proof of Income (`disclose_recipient`)**.

### Run the Interactive Web App Locally

```bash
npm run dev
```

Open `http://localhost:5173`. The app defaults to the **Live Protocol 30 Testnet Interactive Sandbox** with instant role switching (**Treasury · Customer · Employee · Auditor & X-Ray**) and serves the required `COOP: same-origin` + `COEP: credentialless` headers for multithreaded browser WASM proving.

*(Optional gasless Relayer mode: set `OZ_RELAYER_API_KEY` from `https://channels.openzeppelin.com/testnet/gen` in `.env` to route transactions gaslessly through OpenZeppelin Relayer Channels; when unset, Vire transparently falls back to direct Testnet RPC.)*

---

## Live Protocol 30 Testnet Deployment

| Contract | Stellar Testnet Address | Notes |
|---|---|---|
| **`VireTreasuryVault` (Custom SDK 30)** | `CCZC2ATJU2UKOBUU5FYWUWGQKWOAPHLF5I7Q74TEVEUZ57BL7CKKDNJP` | `soroban-sdk 30.0.0`, CAP-84 `MuxedAddress`, proofless bridge |
| **Dedicated `vUSDC` SAC** | `CCEHUANHACYYEF654Y63Z7Q2U3MANJYPX54PJLELFDH6IPHB274RIIHG` | 7-decimal Testnet USDC Stellar Asset Contract |
| **Vire Confidential `vUSDC` Token** | `CA7C5KGGD524S2B7B6ZVPOUAB4PCCOCCDBFZYYYTF3MJPPRYMLO7UENV` | OpenZeppelin `CompliantTokenContract` (`sac_passthrough: false`) |
| **Vire Allowlist Policy** | `CAUWY4MRCRTPTMBM4PS3HBROUFZCI5CRWHXYISCLJCLV54FBWTNWQX24` | OpenZeppelin `AllowlistPolicyContract` |
| **UltraHonk Verifier Registry** | `CDBS5MQSTPJCEH3MKSNEFUMYMOCXZNMO4Y7VAVNIG3KQZRVF7OGLJ3IL` | Nethermind `ultrahonk-soroban-verifier`, all 6 VKs pinned |
| **Confidential Auditor Registry** | `CC4FLEE3NQS42YAFHMVZV7366KZAZYJZ7CU4CFT6QPKDT6IU2F7C3DIG` | Grumpkin auditor public key (`auditor_id = 7`) |

### Verified Seeded Testnet Transactions
- **Raw `W…` SAC Invoice `#1001` (`$3,500`):** `packages/vire-sdk/src/deployment.testnet.json` (`invoice1001RawSac`)
- **Hosted `VireVault.pay_invoice` `#1002` (`$6,500`) & `#1003` (`$5,000`):** see `deployment.testnet.json`
- **Proofless Lump-Sum Shield (`$12,000`, `17.66M` CPU):** see `deployment.testnet.json`
- **Private Payroll — Alice (`$5,500`, `90.81M` CPU):** `4c205f679a7816ac48382e2a16f30c0931d28a8d6d59f3d7f6a28414e5af11eb`
- **Private Payroll — Bob (`$4,000`, `90.84M` CPU):** `1310b3753aea506318e9e2a5f0e415d7128e3bde73582a559a227f090f479ba2`
- **Private Payroll — Charlie (`$2,500`, `90.80M` CPU):** `95c8459b9e798508665166316b7af9c4e1ae5c0880ecacc9ad5dd46d5aba1ff2`

---

## Measured Protocol 30 Benchmarks

| Metric | Measured Live Value |
|---|---|
| Raw `vUSDC_SAC.transfer` → `W…` | `0.25M` CPU |
| Hosted `VireVault.pay_invoice` → `W…` | `0.87M` CPU |
| Proofless `VireVault.shield_to_payroll` | `14.89M` CPU |
| `ConfidentialToken.confidential_transfer` (Ed25519) | `90.8M–91.2M` CPU |
| `ConfidentialToken.confidential_transfer` (WebAuthn P-256 Passkey SA + OZ Relayer) | `97.26M` CPU (`97.26%` of 100M cap — confirmed on Testnet!) |
| Browser Chrome WASM UltraHonk (`transfer` cold / warm) | `3.88s` / `2.77s` |
| Browser Chrome WASM ZK Proof of Income (`disclose_recipient`) | `2.27s` prove / `421ms` verify |

---

## Transparency: What's Complete vs. Testnet Limitations

- **Fully live & verified on Protocol 30 Testnet:** `VireTreasuryVault` contract (`soroban-sdk 30.0.0`, 9 unit + 256 `proptest` fuzz cases), CAP-84 `W…` raw & hosted invoicing, proofless vault-to-confidential shielding, real client-side Noir UltraHonk proving in Node & Chrome WASM, zero-DB event-based balance recovery (`StateEngine`), read-only dual-channel Auditor decryption + CSV export, real ZK Employee Proof of Income (`disclose_recipient`), Passkey Smart Account deployment (`smart-account-kit@0.11.1`), and dual-mode OZ Relayer Channels / zero-key RPC transport.
- **Honest Testnet limitations:**
  1. **Confidentiality, not anonymity:** Per OpenZeppelin's confidential token design, sender/recipient addresses and public deposit/withdrawal boundary amounts stay visible while balances and internal confidential transfer amounts remain hidden. Pooled lump-sum shielding mitigates 1:1 invoice-to-salary correlation.
  2. **Passkey Smart Account CPU ceiling:** Single-signer WebAuthn P-256 + UltraHonk `confidential_transfer` uses `97.26M / 100M` Soroban CPU (`2.74M` headroom). Adding multisig or extra policy contracts on the *same* confidential transfer rule would exceed 100M CPU; spending policies belong on `VireTreasuryVault` (`14.89M` CPU).
  3. **Testnet-only sandbox keys:** `packages/vire-sdk/src/deployment.testnet.json` includes pre-funded Testnet sandbox keys strictly so judges can run `npm run verify` and the live demo with zero setup. Never reuse Testnet sandbox secrets on Mainnet.
  4. **Event retention window:** Zero-DB event sync queries Soroban RPC `getEvents` (~7-day Testnet retention); production deployments should attach a Goldsky/Mercury historical event indexer.

---

## Repository Layout & Attribution

- `contracts/vire-vault/` — Custom `soroban-sdk 30.0.0` `VireTreasuryVault` contract + `proptest` fuzz suite.
- `packages/vire-sdk/` — Unified Protocol 30 (`@stellar/stellar-sdk@17.4.0`) TypeScript SDK (`muxed.ts`, `transport.ts`, `vault.ts`, `confidential-ops.ts`, `reconcile.ts`, `passkey.ts`), incorporating the MIT-licensed Grumpkin/Poseidon2/UltraHonk crypto core & pinned circuits from [`brozorec/stellar-confidential-token-sdk`](https://github.com/brozorec/stellar-confidential-token-sdk) and [`OpenZeppelin/stellar-contracts`](https://github.com/OpenZeppelin/stellar-contracts) (see `packages/vire-sdk/src/confidential-core/UPSTREAM.md`).
- `apps/web/` — Vite + React 19 editorial web interface with COOP/COEP headers and `/api/relay` proxy.
- `scripts/` — `verify.mjs` (1-command judge check), `deploy-testnet.mjs`, and `copy-wasm-assets.mjs`.
