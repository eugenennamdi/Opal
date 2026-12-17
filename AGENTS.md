# AGENTS.md — Opal on Stellar (Protocol 30)

Machine-readable guide for judges and coding agents inspecting, building, and verifying **Opal** (*opaque on the public Stellar ledger, crystal-clear with the right view key*).

## One-Command Verification (Zero Secrets Required)

```bash
npm install && npm run verify
```

`npm run verify` exits `0` only if ALL of the following pass with real cryptography and live Stellar Protocol 30 Testnet transactions:
1. `cargo test --manifest-path contracts/opal-treasury-vault/Cargo.toml` — 7 unit tests + 4 `proptest` fuzz invariants (256 cases) on `OpalTreasuryVault` (`soroban-sdk 30.0.0`).
2. `npm --workspace @opal/sdk run build && npm --workspace @opal/sdk run typecheck && npm --workspace @opal/sdk test` — strict TypeScript compilation natively on `@stellar/stellar-sdk@17.4.0` + 6 `@opal/sdk` cryptographic & CAP-84 unit tests.
3. Live Protocol 30 Testnet reconciliation against `packages/opal-sdk/src/deployment.testnet.json` verifying public chain hides amounts while the read-only Opal Auditor View Key decrypts exact dual-channel totals.
4. Fresh live Protocol 30 Testnet E2E round-trip: CAP-84 `W…` address encoding → raw `oUSDC_SAC.transfer` → SAC `to_muxed_id` event check → proofless `OpalTreasuryVault.shield_to_payroll` → `ConfidentialToken.merge` → real Noir UltraHonk `confidential_transfer` → live Auditor decryption → real ZK `disclose_recipient` Proof of Income generation & third-party verification.

## Common Commands

| Task | Command |
|---|---|
| Verify everything end-to-end (zero env vars) | `npm run verify` |
| Run Rust contract unit + `proptest` fuzz tests | `npm run test:contracts` |
| Run `@opal/sdk` unit tests (CAP-84, Grumpkin ECDH, CSV) | `npm run test:sdk` |
| Build Protocol 30 contract WASM (`wasm32v1-none`) | `npm run build:contracts` |
| Inspect SEP-58 reproducible source archive | `stellar contract build archive --dry-run` |
| Build SDK + copy browser WASM assets + build web app | `npm run build` |
| Run local web app with COOP/COEP headers (`http://localhost:5173`) | `npm run dev` |
| Deploy a brand-new Testnet suite from scratch | `npm run deploy:testnet` |

## Architecture Invariants

- **Single Protocol 30 JS SDK:** Every package uses `@stellar/stellar-sdk@17.4.0` (`@stellar/js-xdr@5`). Do not re-introduce `@stellar/stellar-sdk@14`.
- **Vault Balance Reconciliation Invariant:** `OpalTreasuryVault::shield_to_payroll` MUST check live `token::Client::balance(&self_addr)` (never an internal counter) so passive raw `SAC.transfer(to: W…)` deposits and hosted `pay_invoice` calls never desync.
- **Nested Contract Auth:** `OpalTreasuryVault::shield_to_payroll` MUST call `env.authorize_as_current_contract(...)` for `underlying.transfer(vault, conf_token, amount)` before invoking `ConfidentialToken::deposit`, and `C_vault` must remain allowlisted on `AllowlistPolicyContract`.
- **Browser UltraHonk Proving:** `@aztec/bb.js` must load via `setUltraHonkBackendLoader` from `/bb/index.js`, Noir `.wasm` binaries must sit in `apps/web/public/`, and `COOP: same-origin` + `COEP: credentialless` headers must remain enabled in `vite.config.ts` and `vercel.json`.
- **Soroban CPU Budget:** Single-signer WebAuthn Passkey Smart Account + UltraHonk `confidential_transfer` uses `97.26M / 100M` CPU. Never attach additional policy contracts to the confidential token signer rule; attach spending policies only to `OpalTreasuryVault` (`14.89M` CPU).
