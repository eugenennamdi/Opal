# `@opal/sdk`

TypeScript SDK for **Opal** on **Stellar Protocol 30 ("Bell")**, built natively on `@stellar/stellar-sdk@17.4.0`.

Supports both browser (WASM UltraHonk proving, WebAuthn Passkey Smart Accounts) and Node.js (`@opal/sdk/node` circuit & VK loaders).

## Modules

| Module | Purpose |
|---|---|
| `muxed.ts` | Protocol 30 CAP-84 `W…` muxed contract address codec + SAC `to_muxed_id` event scanner |
| `vault.ts` | Typed client for [`OpalTreasuryVault`](../../contracts/opal-treasury-vault/src/lib.rs) (create/cancel/pay invoices, proofless `shield_to_payroll`, stats, events) |
| `transport.ts` | Dual-mode Soroban transport: gasless OpenZeppelin Relayer Channels + zero-key direct RPC fallback |
| `confidential-ops.ts` | On-chain invocations for OpenZeppelin Confidential Token (`register`, `deposit`, `merge`, `confidential_transfer`, `withdraw`) |
| `reconcile.ts` | Multi-stream Auditor X-Ray reconciler, accounting conservation proof (`$0.00` variance check), in-memory Grumpkin decryption toggle, and RFC 4180 CSV export |
| `passkey.ts` | OpenZeppelin `smart-account-kit` WebAuthn Passkey Smart Account integration (SDK-17 XDR bridge + local Testnet fee-payer support) |
| `confidential-core/` | MIT-licensed Grumpkin Pedersen commitments, Poseidon2, Noir UltraHonk witnesses, `StateEngine`, auditor decryption, and `disclose_recipient` Proof of Income |

## Quick Examples

### 1. Derive a Unique CAP-84 Invoice Address (`W…`) on One Vault Contract
```ts
import { encodeInvoiceAddress, decodeInvoiceAddress, TESTNET_DEPLOYMENT } from "@opal/sdk";

const wAddress = encodeInvoiceAddress(TESTNET_DEPLOYMENT.contracts.vault, 1004n);
const { contractId, invoiceId } = decodeInvoiceAddress(wAddress);
// contractId === TESTNET_DEPLOYMENT.contracts.vault, invoiceId === 1004n
```

### 2. Reconcile Public vs. Auditor View & Verify Accounting Conservation
```ts
import {
  ChainClient,
  OpalTransport,
  OpalVaultClient,
  TESTNET_DEPLOYMENT,
  buildReconciliationReport,
  formatUsdc,
} from "@opal/sdk";

const transport = new OpalTransport({
  rpcUrl: TESTNET_DEPLOYMENT.rpcUrl,
  networkPassphrase: TESTNET_DEPLOYMENT.networkPassphrase,
});
const vault = new OpalVaultClient({
  transport,
  vaultId: TESTNET_DEPLOYMENT.contracts.vault,
  underlyingSac: TESTNET_DEPLOYMENT.contracts.underlyingSac,
});
const chain = new ChainClient({
  rpcUrl: TESTNET_DEPLOYMENT.rpcUrl,
  networkPassphrase: TESTNET_DEPLOYMENT.networkPassphrase,
  contracts: {
    token: TESTNET_DEPLOYMENT.contracts.confidentialToken,
    verifier: TESTNET_DEPLOYMENT.contracts.verifier,
    auditor: TESTNET_DEPLOYMENT.contracts.auditor,
  },
});

const report = await buildReconciliationReport({
  vaultClient: vault,
  chainClient: chain,
  startLedger: TESTNET_DEPLOYMENT.startLedger,
  auditorSk: BigInt("0x" + TESTNET_DEPLOYMENT.sandbox.auditor.viewKeyHex),
});

console.log("Public vault balanced:", report.conservation?.publicVaultBalanced);
console.log("Payroll pool balanced:", report.conservation?.payrollPoolBalanced);
console.log("Decrypted payroll out:", formatUsdc(report.totals.totalDecryptedPayrollOut));
```

## Testing

```bash
npm --workspace @opal/sdk run build
npm --workspace @opal/sdk run typecheck
npm --workspace @opal/sdk test
```
