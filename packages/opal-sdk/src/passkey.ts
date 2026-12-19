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
import { LocalStorageAdapter, SmartAccountKit } from "smart-account-kit";
import { xdr } from "@stellar/stellar-sdk";
import { SMART_ACCOUNT_TESTNET, STELLAR_TESTNET } from "./config.js";
import { randomScalar } from "./confidential-core/crypto/field.js";
import type { OpalSigner, SubmissionMode } from "./transport.js";

const PASSKEY_CONF_SK_PREFIX = "opal:passkey-conf-sk:v1:";

export interface OpalPasskeyOptions {
  rpcUrl?: string;
  networkPassphrase?: string;
  /** Optional relayer proxy URL (e.g. "/api/relay"). When omitted and deployerSecret is set, deploys via direct Testnet RPC. */
  relayerUrl?: string;
  /** Optional funded Testnet deployer secret for zero-key local RPC passkey creation without a relayer. */
  deployerSecret?: string;
}

export interface ConnectedPasskeyWallet {
  contractId: string;
  credentialId: string;
  confidentialSkHex: string;
  submissionMode: SubmissionMode;
  deployTxHash?: string;
  kit: SmartAccountKit;
  signer: OpalSigner;
}

export function createOpalSmartAccountKit(params?: OpalPasskeyOptions): SmartAccountKit {
  const useLocalRpcDeployer = !params?.relayerUrl && Boolean(params?.deployerSecret);
  const storageKey = useLocalRpcDeployer ? "opal_sa_rpc_v1" : "opal_sa_relayer_v1";
  return new SmartAccountKit({
    rpcUrl: params?.rpcUrl ?? STELLAR_TESTNET.rpcUrl,
    networkPassphrase: params?.networkPassphrase ?? STELLAR_TESTNET.networkPassphrase,
    accountWasmHash: SMART_ACCOUNT_TESTNET.accountWasmHash,
    webauthnVerifierAddress: SMART_ACCOUNT_TESTNET.webauthnVerifier,
    relayerUrl: useLocalRpcDeployer
      ? undefined
      : (params?.relayerUrl ?? SMART_ACCOUNT_TESTNET.defaultRelayerProxy),
    deployerSecret: useLocalRpcDeployer ? params?.deployerSecret : undefined,
    storage: typeof window !== "undefined" ? new LocalStorageAdapter(storageKey) : undefined,
    rpName: "Opal Confidential Treasury",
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

function makePasskeySigner(kit: SmartAccountKit, contractId: string): OpalSigner {
  return {
    publicKey: contractId,
    isSmartAccount: true,
    async sign(): Promise<string> {
      throw new Error(
        "Smart accounts sign Soroban auth entries via relayer or sponsored RPC, not raw tx envelopes",
      );
    },
    async signAuthEntry(entry, expirationLedger) {
      // Bridge @stellar/stellar-sdk@17 XDR with smart-account-kit's internal SDK-14 XDR via base64
      const signedB64 = await kit.signAuthEntry(entry.toXdr("base64"), {
        expiration: expirationLedger,
      });
      return xdr.SorobanAuthorizationEntry.fromXdr(signedB64, "base64");
    },
  };
}

/** Creates and deploys a new WebAuthn Passkey Smart Account on Stellar Testnet. */
export async function createPasskeySmartAccount(
  userName: string,
  opts?: OpalPasskeyOptions,
): Promise<ConnectedPasskeyWallet> {
  const useLocalRpc = !opts?.relayerUrl && Boolean(opts?.deployerSecret);
  const submissionMode: SubmissionMode = useLocalRpc ? "rpc" : "relayer";
  const kit = createOpalSmartAccountKit(opts);
  const created = await kit.createWallet("Opal Treasury", userName, {
    autoSubmit: true,
    forceMethod: submissionMode,
  });
  if (created.submitResult && !created.submitResult.success) {
    throw new Error(
      String(created.submitResult.error ?? "Passkey smart account deployment failed"),
    );
  }
  const confidentialSkHex = getOrCreatePasskeyConfSk(created.contractId);
  return {
    contractId: created.contractId,
    credentialId: created.credentialId,
    confidentialSkHex,
    submissionMode,
    deployTxHash: created.submitResult?.success ? created.submitResult.hash : undefined,
    kit,
    signer: makePasskeySigner(kit, created.contractId),
  };
}

/** Reconnects an existing WebAuthn Passkey Smart Account on this device (prompting WebAuthn if needed). */
export async function connectPasskeySmartAccount(
  opts?: OpalPasskeyOptions,
): Promise<ConnectedPasskeyWallet> {
  const useLocalRpc = !opts?.relayerUrl && Boolean(opts?.deployerSecret);
  const submissionMode: SubmissionMode = useLocalRpc ? "rpc" : "relayer";
  const kit = createOpalSmartAccountKit(opts);
  const connected = await kit.connectWallet({ prompt: true });
  if (!connected?.contractId || !connected?.credentialId) {
    throw new Error("No Passkey Smart Account selected");
  }
  const confidentialSkHex = getOrCreatePasskeyConfSk(connected.contractId);
  return {
    contractId: connected.contractId,
    credentialId: connected.credentialId,
    confidentialSkHex,
    submissionMode,
    kit,
    signer: makePasskeySigner(kit, connected.contractId),
  };
}
