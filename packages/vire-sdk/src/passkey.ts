/**
 * Browser WebAuthn Passkey Smart Account integration (`smart-account-kit@0.11.1`,
 * OpenZeppelin `stellar-accounts v0.8.0`).
 *
 * Uses the canonical Protocol 30 Testnet Smart Account WASM & WebAuthn P-256
 * verifier, keeping the Confidential Token context rule single-signer so
 * `WebAuthn __check_auth + UltraHonk confidential_transfer` stays inside
 * Soroban's 100M CPU instruction budget (benchmarked at 97.26M on Testnet).
 *
 * Because WebAuthn P-256 ECDSA assertions use randomized nonces (unlike
 * deterministic Ed25519), the user's Grumpkin confidential scalar (`sk`) is
 * generated via CSPRNG and persisted locally alongside an exportable recovery
 * key hex so balances are never orphaned across sessions.
 */
import { SmartAccountKit } from "smart-account-kit";
import { SMART_ACCOUNT_TESTNET, STELLAR_TESTNET } from "./config.js";
import { randomScalar } from "./confidential-core/crypto/field.js";
import type { VireSigner } from "./transport.js";

const PASSKEY_CONF_SK_PREFIX = "vire:passkey-conf-sk:v1:";

export interface ConnectedPasskeyWallet {
  contractId: string;
  credentialId: string;
  confidentialSkHex: string;
  kit: SmartAccountKit;
  signer: VireSigner;
}

export function createVireSmartAccountKit(params?: {
  rpcUrl?: string;
  networkPassphrase?: string;
  relayerUrl?: string;
}): SmartAccountKit {
  return new SmartAccountKit({
    rpcUrl: params?.rpcUrl ?? STELLAR_TESTNET.rpcUrl,
    networkPassphrase: params?.networkPassphrase ?? STELLAR_TESTNET.networkPassphrase,
    accountWasmHash: SMART_ACCOUNT_TESTNET.accountWasmHash,
    webauthnVerifierAddress: SMART_ACCOUNT_TESTNET.webauthnVerifier,
    relayerUrl: params?.relayerUrl ?? SMART_ACCOUNT_TESTNET.defaultRelayerProxy,
    rpName: "Vire Confidential Treasury",
    rpId: typeof window !== "undefined" ? window.location.hostname : "localhost",
  });
}

function getOrCreatePasskeyConfSk(contractId: string): string {
  const key = `${PASSKEY_CONF_SK_PREFIX}${contractId}`;
  if (typeof window !== "undefined" && window.localStorage) {
    const existing = window.localStorage.getItem(key);
    if (existing && /^[0-9a-f]{64}$/i.test(existing)) return existing;
    const fresh = randomScalar().toString(16).padStart(64, "0");
    window.localStorage.setItem(key, fresh);
    return fresh;
  }
  return randomScalar().toString(16).padStart(64, "0");
}

export function importPasskeyConfSk(contractId: string, skHex: string): void {
  const clean = skHex.trim().replace(/^0x/i, "");
  if (!/^[0-9a-f]{64}$/i.test(clean)) {
    throw new Error("Recovery key must be a 64-character hex scalar");
  }
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(`${PASSKEY_CONF_SK_PREFIX}${contractId}`, clean);
  }
}

function makePasskeySigner(kit: SmartAccountKit, contractId: string): VireSigner {
  return {
    publicKey: contractId,
    isSmartAccount: true,
    async sign(): Promise<string> {
      throw new Error("Smart accounts sign Soroban auth entries via relayer, not raw tx envelopes");
    },
    async signAuthEntry(entry, expirationLedger) {
      return kit.signAuthEntry(entry, { expiration: expirationLedger });
    },
  };
}

/** Creates and deploys a new gasless WebAuthn Passkey Smart Account on Testnet. */
export async function createPasskeySmartAccount(
  userName: string,
  opts?: { relayerUrl?: string },
): Promise<ConnectedPasskeyWallet> {
  const kit = createVireSmartAccountKit(opts);
  const created = await kit.createWallet("Vire Treasury", userName, {
    autoSubmit: true,
  });
  if (created.submitResult && !created.submitResult.success) {
    throw new Error(String(created.submitResult.error ?? "Passkey smart account deployment failed"));
  }
  const confidentialSkHex = getOrCreatePasskeyConfSk(created.contractId);
  return {
    contractId: created.contractId,
    credentialId: created.credentialId,
    confidentialSkHex,
    kit,
    signer: makePasskeySigner(kit, created.contractId),
  };
}

/** Reconnects an existing WebAuthn Passkey Smart Account on this device. */
export async function connectPasskeySmartAccount(opts?: {
  relayerUrl?: string;
}): Promise<ConnectedPasskeyWallet> {
  const kit = createVireSmartAccountKit(opts);
  const connected = await kit.connectWallet();
  if (!connected?.contractId || !connected?.credentialId) {
    throw new Error("No Passkey Smart Account selected");
  }
  const confidentialSkHex = getOrCreatePasskeyConfSk(connected.contractId);
  return {
    contractId: connected.contractId,
    credentialId: connected.credentialId,
    confidentialSkHex,
    kit,
    signer: makePasskeySigner(kit, connected.contractId),
  };
}
