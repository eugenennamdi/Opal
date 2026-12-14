# Upstream Attribution

`packages/vire-sdk/src/confidential-core/` and `packages/vire-sdk/circuits/` incorporate the MIT-licensed TypeScript client core and pinned Noir UltraHonk circuits from:

- **Client SDK:** [`brozorec/stellar-confidential-token-sdk`](https://github.com/brozorec/stellar-confidential-token-sdk) (commit `aad17069714713bcb36fa376d0f2a87743e8e2a7`, v0.3.0, MIT License — see `LICENSE`).
- **On-Chain Contracts & Circuits:** [`OpenZeppelin/stellar-contracts`](https://github.com/OpenZeppelin/stellar-contracts) (`packages/confidential`, commit `a3725b841f2209cb686e7597258b71e852c928f1`, `soroban-sdk 30.0.0`, MIT License).

## Local Modifications for Stellar Protocol 30 (`@stellar/stellar-sdk@17.4.0`)

Only the thin Soroban XDR/RPC wrappers in `src/confidential-core/chain/` (`admin.ts`, `client.ts`, `events.ts`, `factory.ts`, `payload.ts`) were updated from `@stellar/stellar-sdk@14` (`js-xdr@4`) to native Protocol 30 `@stellar/stellar-sdk@17.4.0` (`js-xdr@5`) so the entire Vire monorepo shares one unified Protocol 30 SDK alongside CAP-84 `W...` muxed addresses and `smart-account-kit@0.11.1`. All Grumpkin/Poseidon2 cryptography, Noir witnesses, UltraHonk proving, auditor decryption, and selective disclosure verification logic remain unmodified.
