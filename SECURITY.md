# Security Policy & Cryptographic Threat Model

**Opal** is confidential business payroll and muxed-invoicing infrastructure built on Stellar Protocol 30 (`soroban-sdk 30.0.0`) and OpenZeppelin Confidential Tokens (Grumpkin Pedersen commitments + Noir UltraHonk proofs).

## Privacy Guarantees vs. Boundaries

Opal is explicit about what stays opaque on-chain and what remains public:

| Property | On-Chain Visibility | Mechanism |
|---|---|---|
| Inbound invoice payments (`W…` → `C_vault`) | **Public** (addresses, `invoice_id`, amount) | Protocol 30 CAP-84 muxed addresses on `OpalTreasuryVault` & SAC |
| Treasury-to-payroll lump-sum shielding | **Public boundary** (batch total only) | Proofless `OpalTreasuryVault::shield_to_payroll` pooling multiple invoices |
| Confidential account balances | **Opaque** (Grumpkin Pedersen commitment) | OpenZeppelin `CompliantTokenContract` |
| Payroll & vendor transfer amounts | **Opaque** (`r_e`, `v_tilde`, `v_aud_s` Poseidon2 ciphertexts; Noir UltraHonk proves conservation, range, & encryption correctness on L1) | Client-side Noir UltraHonk proof verified on-chain |
| Transfer counterparties (`from`, `to`) | **Public** | Per OpenZeppelin Confidential Token architecture (confidentiality, not anonymity) |
| Opal Auditor View reconciliation | **Read-only selective decryption** | Grumpkin `auditor_id` view key; zero spend capability |
| Employee Proof of Income | **Off-chain ZK selective disclosure** | `disclose_recipient` ZK UltraHonk circuit bound to live chain state & recipient nonce |

Pooled lump-sum shielding breaks trivial 1:1 invoice-to-salary correlation while keeping public corporate treasury accounting clean.

## Smart Contract Invariants (`contracts/opal-treasury-vault`)

Verified via unit tests and 256 randomized `proptest` fuzz runs in `contracts/opal-treasury-vault/src/test.rs`:

1. **Live Balance Reconciliation (`shield_to_payroll`):** Always validates against live `token::Client::balance(&self_addr)` rather than an internal counter, ensuring passive raw `SAC.transfer(to: W…)` deposits and hosted `pay_invoice` calls never desync vault solvency.
2. **Scoped Nested Authorization:** `shield_to_payroll` invokes `env.authorize_as_current_contract(...)` strictly scoped to the single `underlying.transfer(vault, conf_token, amount)` call before invoking `ConfidentialToken::deposit`.
3. **Invoice & Batch Bounds:** Enforces exact muxed contract target (`MuxedAddress` resolving to `C_vault` with non-zero `u64` ID), duplicate invoice rejection, expiration timestamp checks, cancellation finality, strict no-overpayment bounds on hosted `pay_invoice`, and `MAX_BATCH_INVOICE_IDS = 64` per `ShieldBatch` to prevent storage/CPU blowup. *(By Protocol 30 CAP-84 design, raw universal `SAC.transfer(to: W…)` settles directly into the vault without invoking `pay_invoice`—so raw deposits reconcile via live SAC balance and SAC `to_muxed_id` events rather than mutating hosted `Invoice.paid_amount`.)*
4. **Pause, Withdrawal, CEI & Treasury Guards:** The vault `admin` can pause/unpause settlement (`set_paused`), withdraw unshielded public surplus (`withdraw_public`, rejecting self-transfer to the vault so accounting conservation counters cannot drift), and rotate the confidential treasury destination (`set_treasury`, rejecting the vault or token contract addresses so shielded funds cannot be trapped). All value-moving functions commit state transitions before external calls (strict CEI) and enforce `require_auth` on every privileged entrypoint.
5. **Relayer Proxy Allowlist (`apps/web/api/relay.ts`):** Decodes every incoming Soroban `HostFunction` XDR and rejects any invocation not targeting Opal's deployed `vault`, `underlyingSac`, or `confidentialToken` contracts and allowed methods (`403 Forbidden`), preventing third-party fee-sponsorship abuse.
6. **Soroban CPU Budget Discipline:** On-chain UltraHonk `confidential_transfer` verification uses `~91M–100M` CPU. Treasury policies and multi-sig controls should be attached to `OpalTreasuryVault` (`~15M–25M` CPU) rather than stacked onto confidential transfer hooks.

## Testnet Sandbox Keys Disclaimer

`packages/opal-sdk/src/deployment.testnet.json` intentionally embeds pre-funded **Stellar Testnet-only** sandbox credentials so developers and auditors can run `npm run verify` and the interactive Testnet sandbox with zero `.env` configuration.

**Never** reuse Testnet sandbox keys, viewing scalars, or relayer keys on Stellar Mainnet.

## Production Hardening Checklist (Pre-Mainnet)

Before deploying to Stellar Mainnet:
- Complete an independent security audit of `contracts/opal-treasury-vault` alongside OpenZeppelin's audited `stellar-contracts` Confidential Token contracts.
- Replace the 7-day Soroban RPC `getEvents` window with a persistent historical event indexer (e.g., Goldsky or Mercury).
- Store confidential secret scalars (`sk`) in encrypted hardware/KMS-backed client vaults rather than ephemeral browser state.
- Deploy `OpalTreasuryVault` behind a multi-signer corporate treasury admin with on-chain spending-limit policies.

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories on [`eugenennamdi/opal`](https://github.com/eugenennamdi/opal/security/advisories/new) rather than opening a public issue. Include reproduction steps, affected contract or SDK file paths, and impact assessment.
