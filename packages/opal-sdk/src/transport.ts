/**
 * Dual-mode Protocol 30 Soroban transaction transport:
 *
 * 1. **Gasless Relayer Mode (OpenZeppelin Relayer Channels / Proxy):**
 *    Signs ONLY the Soroban authorization entry (`authorizeEntry`) and submits
 *    `{ func, auth }` to OpenZeppelin Relayer Channels so the user pays 0 XLM gas.
 *
 * 2. **Zero-Key Direct RPC Mode (Friendbot Fallback):**
 *    When no relayer API key or proxy URL is configured (e.g. a judge cloning
 *    the repo and running `npm run verify` with zero `.env` secrets), submits
 *    directly to Soroban RPC using the signer's Testnet account.
 */
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  authorizeEntry,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import type { Signer } from "./confidential-core/chain/client.js";

type ChannelsClientLike = {
  submitSorobanTransaction(params: {
    func: string;
    auth: string[];
  }): Promise<{ hash?: string; status?: string; transactionId?: string }>;
};

const CHANNELS_SPECIFIER = "@openzeppelin/relayer-plugin-channels";

const ALLOWED_METHODS_BY_ROLE = {
  vault: new Set([
    "create_invoice",
    "cancel_invoice",
    "pay_invoice",
    "shield_to_payroll",
    "withdraw_public",
    "set_paused",
    "set_treasury",
  ]),
  underlyingSac: new Set(["transfer"]),
  confidentialToken: new Set([
    "register",
    "deposit",
    "merge",
    "confidential_transfer",
    "withdraw",
  ]),
} as const;

/**
 * Validates that a base64 Soroban `HostFunction` XDR targets ONLY Opal's deployed
 * contracts (`vault`, `underlyingSac`, `confidentialToken`) and expected entrypoints,
 * preventing unauthorized third-party contract sponsorship through `/api/relay`.
 */
export function assertAllowedOpalRelayHostFunction(
  funcB64: string,
  contracts: { vault: string; underlyingSac: string; confidentialToken: string },
): { contractId: string; method: string } {
  let hf: xdr.HostFunction;
  try {
    hf = xdr.HostFunction.fromXDR(funcB64, "base64");
  } catch {
    throw new Error("Invalid Soroban HostFunction XDR");
  }
  if (hf.type !== "hostFunctionTypeInvokeContract") {
    throw new Error(`Disallowed HostFunction type: ${hf.type}`);
  }
  const contractId = Address.fromScAddress(hf.invokeContract.contractAddress).toString();
  const method = String(hf.invokeContract.functionName);

  if (contractId === contracts.vault && ALLOWED_METHODS_BY_ROLE.vault.has(method)) {
    return { contractId, method };
  }
  if (contractId === contracts.underlyingSac && ALLOWED_METHODS_BY_ROLE.underlyingSac.has(method)) {
    return { contractId, method };
  }
  if (
    contractId === contracts.confidentialToken &&
    ALLOWED_METHODS_BY_ROLE.confidentialToken.has(method)
  ) {
    return { contractId, method };
  }
  throw new Error(`Relayer only sponsors Opal contracts/methods (rejected ${contractId}.${method})`);
}

/** Signals a transaction already reached the network (never safe to re-broadcast with a new seq). */
class SubmittedTxError extends Error {
  readonly txHash: string;
  constructor(txHash: string, message: string) {
    super(message);
    this.name = "SubmittedTxError";
    this.txHash = txHash;
  }
}

export type SubmissionMode = "relayer" | "rpc";

export interface RelayerConfig {
  /** Direct OpenZeppelin Relayer Channels endpoint (Node / backend). */
  baseUrl?: string;
  apiKey?: string;
  /** Optional browser-safe HTTP proxy endpoint accepting POST `{ func, auth }`. */
  proxyUrl?: string;
}

export interface TxExecutionMetrics {
  hash: string;
  ledger: number;
  mode: SubmissionMode;
  cpuInsns?: number;
  writeBytes?: number;
  resourceFee?: string;
  returnValue?: xdr.ScVal;
}

/**
 * Abstract authorization signer capable of signing either a full transaction
 * (direct RPC mode) or a standalone Soroban auth entry (gasless Relayer mode).
 */
export interface OpalSigner extends Signer {
  /** Sign a single Soroban authorization entry for gasless `{ func, auth }` submission. */
  signAuthEntry?(
    entry: xdr.SorobanAuthorizationEntry,
    expirationLedger: number,
    networkPassphrase: string,
  ): Promise<xdr.SorobanAuthorizationEntry>;
}

/** Wraps an Ed25519 Stellar Keypair as a dual-mode `OpalSigner` (RPC + gasless Relayer). */
export function keypairOpalSigner(secretKey: string, networkPassphrase: string): OpalSigner {
  const kp = Keypair.fromSecret(secretKey);
  return {
    publicKey: kp.publicKey(),
    async sign(txXdrBase64: string): Promise<string> {
      const tx = TransactionBuilder.fromXDR(txXdrBase64, networkPassphrase);
      tx.sign(kp);
      return tx.toXDR();
    },
    async signAuthEntry(entry, expirationLedger, passphrase) {
      return authorizeEntry(entry, kp, expirationLedger, passphrase);
    },
  };
}

export async function withRpcRetry<T>(
  label: string,
  fn: () => Promise<T>,
  retries = 4,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = String((err as Error)?.message ?? err);
      // Do not retry deterministic contract/simulation errors or already-broadcast transactions
      if (
        err instanceof SubmittedTxError ||
        msg.includes("HostError") ||
        msg.includes("Error(Contract") ||
        msg.includes("Error(Auth") ||
        msg.includes("simulate ") ||
        msg.includes("failed on-chain") ||
        attempt === retries
      ) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  throw lastErr;
}

/**
 * Funds a Testnet `G...` account via Stellar Friendbot (idempotent if already funded).
 */
export async function fundWithFriendbot(
  publicKey: string,
  friendbotUrl = "https://friendbot.stellar.org",
): Promise<void> {
  const res = await withRpcRetry(`friendbot:${publicKey}`, () =>
    fetch(`${friendbotUrl}?addr=${encodeURIComponent(publicKey)}`),
  );
  if (res.ok) return;
  const text = await res.text();
  if (text.includes("createAccountAlreadyExist")) return;
  throw new Error(`Friendbot failed (${res.status}): ${text.slice(0, 200)}`);
}

export class OpalTransport {
  readonly server: rpc.Server;
  readonly networkPassphrase: string;
  readonly relayer?: RelayerConfig;
  private channelsClient?: ChannelsClientLike;

  constructor(params: {
    rpcUrl: string;
    networkPassphrase: string;
    relayer?: RelayerConfig;
  }) {
    this.server = new rpc.Server(params.rpcUrl, {
      allowHttp: params.rpcUrl.startsWith("http://"),
    });
    this.networkPassphrase = params.networkPassphrase;
    this.relayer = params.relayer;
  }

  get hasRelayer(): boolean {
    return Boolean(
      (this.relayer?.baseUrl && this.relayer?.apiKey) || this.relayer?.proxyUrl,
    );
  }

  private async getChannelsClient(): Promise<ChannelsClientLike | undefined> {
    if (this.channelsClient) return this.channelsClient;
    if (!this.relayer?.baseUrl || !this.relayer?.apiKey) return undefined;
    const mod = (await import(/* @vite-ignore */ CHANNELS_SPECIFIER)) as {
      ChannelsClient: new (cfg: { baseUrl: string; apiKey: string }) => ChannelsClientLike;
    };
    this.channelsClient = new mod.ChannelsClient({
      baseUrl: this.relayer.baseUrl,
      apiKey: this.relayer.apiKey,
    });
    return this.channelsClient;
  }

  /**
   * Executes any Soroban contract call, preferring gasless Relayer Channels
   * when configured and supported by the signer, with automatic zero-key
   * direct RPC fallback ONLY when relayer submission itself did not broadcast.
   */
  async invokeContract(params: {
    contractId: string;
    method: string;
    args: xdr.ScVal[];
    signer: OpalSigner;
    /** Optional simulation source account override. */
    simulationSource?: string;
    preferRelayer?: boolean;
  }): Promise<TxExecutionMetrics> {
    const { contractId, method, args, signer } = params;
    const useRelayer =
      (params.preferRelayer ?? true) &&
      this.hasRelayer &&
      typeof signer.signAuthEntry === "function";

    if (useRelayer) {
      try {
        return await this.invokeViaRelayer(
          contractId,
          method,
          args,
          signer,
          params.simulationSource,
        );
      } catch (err) {
        const msg = String((err as Error)?.message ?? err);
        if (
          err instanceof SubmittedTxError ||
          msg.includes("HostError") ||
          msg.includes("Error(Contract") ||
          msg.includes("Error(Auth") ||
          msg.includes("simulate ") ||
          msg.includes("failed on-chain")
        ) {
          throw err;
        }
        // Fallback cleanly to direct RPC ONLY when pre-broadcast relayer transport/proxy fails
      }
    }

    return this.invokeDirectRpc(contractId, method, args, signer);
  }

  /** Submits a generic non-invoke Stellar operation (e.g., changeTrust, uploadWasm, createContract). */
  async submitOperation(kp: Keypair, op: xdr.Operation, label: string): Promise<TxExecutionMetrics> {
    const prepared = await withRpcRetry(`prep:${label}`, async () => {
      const source = await this.server.getAccount(kp.publicKey());
      const tx = new TransactionBuilder(source, {
        fee: BASE_FEE,
        networkPassphrase: this.networkPassphrase,
      })
        .addOperation(op)
        .setTimeout(180)
        .build();

      let finalTx = tx;
      let cpuInsns: number | undefined;
      let writeBytes: number | undefined;
      let resourceFee: string | undefined;

      if (op.body.type === "invokeHostFunction") {
        const sim = await this.server.simulateTransaction(tx);
        if (rpc.Api.isSimulationError(sim)) {
          throw new Error(`simulate ${label} failed: ${sim.error}`);
        }
        const sd = sim.transactionData.build();
        cpuInsns = sd.resources.instructions;
        writeBytes = sd.resources.writeBytes;
        resourceFee = sim.minResourceFee;
        finalTx = rpc.assembleTransaction(tx, sim).build();
      }

      finalTx.sign(kp);
      return { finalTx, cpuInsns, writeBytes, resourceFee };
    });

    const sent = await this.server.sendTransaction(prepared.finalTx);
    if (sent.status === "ERROR") {
      throw new Error(`send ${label} rejected: ${JSON.stringify(sent.errorResult)}`);
    }
    const res = await this.pollUntilConfirmed(sent.hash, label);
    return {
      hash: sent.hash,
      ledger: res.ledger,
      mode: "rpc",
      cpuInsns: prepared.cpuInsns,
      writeBytes: prepared.writeBytes,
      resourceFee: prepared.resourceFee,
      returnValue: res.returnValue,
    };
  }

  private async invokeDirectRpc(
    contractId: string,
    method: string,
    args: xdr.ScVal[],
    signer: OpalSigner,
  ): Promise<TxExecutionMetrics> {
    const prepared = await withRpcRetry(`prep:${method}`, async () => {
      const source = await this.server.getAccount(signer.publicKey);
      const tx = new TransactionBuilder(source, {
        fee: BASE_FEE,
        networkPassphrase: this.networkPassphrase,
      })
        .addOperation(new Contract(contractId).call(method, ...args))
        .setTimeout(180)
        .build();

      const sim = await this.server.simulateTransaction(tx);
      if (rpc.Api.isSimulationError(sim)) {
        throw new Error(`simulate ${method} failed: ${sim.error}`);
      }
      const sd = sim.transactionData.build();
      const assembled = rpc.assembleTransaction(tx, sim).build();
      const signedXdr = await signer.sign(assembled.toXDR());
      const signedTx = TransactionBuilder.fromXDR(signedXdr, this.networkPassphrase);
      return {
        signedTx,
        cpuInsns: sd.resources.instructions,
        writeBytes: sd.resources.writeBytes,
        resourceFee: sim.minResourceFee,
      };
    });

    const sent = await this.server.sendTransaction(prepared.signedTx);
    if (sent.status === "ERROR") {
      throw new Error(`send ${method} rejected: ${JSON.stringify(sent.errorResult)}`);
    }
    const res = await this.pollUntilConfirmed(sent.hash, method);
    return {
      hash: sent.hash,
      ledger: res.ledger,
      mode: "rpc",
      cpuInsns: prepared.cpuInsns,
      writeBytes: prepared.writeBytes,
      resourceFee: prepared.resourceFee,
      returnValue: res.returnValue,
    };
  }

  private async invokeViaRelayer(
    contractId: string,
    method: string,
    args: xdr.ScVal[],
    signer: OpalSigner,
    simulationSource?: string,
  ): Promise<TxExecutionMetrics> {
    const op = new Contract(contractId).call(method, ...args);
    const hostFunc =
      op.body.type === "invokeHostFunction"
        ? op.body.invokeHostFunctionOp.hostFunction
        : null;
    if (!hostFunc) {
      throw new Error(`Expected invokeHostFunction op for ${method}`);
    }

    const simAccountId = simulationSource ?? signer.publicKey;

    let simAccount;
    try {
      simAccount = await this.server.getAccount(simAccountId);
    } catch {
      simAccount = new Account(simAccountId, "0");
    }

    const simTx = new TransactionBuilder(simAccount, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(op)
      .setTimeout(180)
      .build();

    const sim = await withRpcRetry(`sim:${method}`, () =>
      this.server.simulateTransaction(simTx),
    );
    if (rpc.Api.isSimulationError(sim)) {
      throw new Error(`simulate ${method} failed: ${sim.error}`);
    }

    const expirationLedger = sim.latestLedger + 120;
    const rawAuths = sim.result?.auth ?? [];
    const signedAuths: xdr.SorobanAuthorizationEntry[] = [];
    for (const entry of rawAuths) {
      const cred = entry.credentials;
      const addrCred =
        cred.type === "sorobanCredentialsAddress"
          ? cred.address
          : cred.type === "sorobanCredentialsAddressV2"
            ? cred.addressV2
            : null;
      if (addrCred) {
        const entryAddr = Address.fromScAddress(addrCred.address).toString();
        if (entryAddr === signer.publicKey) {
          signedAuths.push(
            await signer.signAuthEntry!(entry, expirationLedger, this.networkPassphrase),
          );
          continue;
        }
      }
      signedAuths.push(entry);
    }

    // Measure exact signed simulation resources (includes __check_auth CPU for smart accounts!)
    let cpuInsns: number | undefined;
    let writeBytes: number | undefined;
    let resourceFee: string | undefined;
    try {
      const checkTx = new TransactionBuilder(simAccount, {
        fee: BASE_FEE,
        networkPassphrase: this.networkPassphrase,
      })
        .addOperation(Operation.invokeHostFunction({ func: hostFunc, auth: signedAuths }))
        .setTimeout(180)
        .build();
      const simSigned = await this.server.simulateTransaction(checkTx);
      if (!rpc.Api.isSimulationError(simSigned)) {
        const sd = simSigned.transactionData.build();
        cpuInsns = sd.resources.instructions;
        writeBytes = sd.resources.writeBytes;
        resourceFee = simSigned.minResourceFee;
      }
    } catch {
      // Non-fatal metric capture
    }

    const funcB64 = hostFunc.toXdr("base64");
    const authB64 = signedAuths.map((a) => a.toXdr("base64"));

    let txHash: string;
    const channelsClient = await this.getChannelsClient();
    if (channelsClient) {
      const relRes = await channelsClient.submitSorobanTransaction({
        func: funcB64,
        auth: authB64,
      });
      if (!relRes.hash) {
        throw new Error(`OZ Relayer returned no hash: ${JSON.stringify(relRes)}`);
      }
      txHash = relRes.hash;
    } else if (this.relayer?.proxyUrl) {
      const res = await fetch(this.relayer.proxyUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ func: funcB64, auth: authB64 }),
      });
      const data = (await res.json()) as { hash?: string; error?: string };
      if (!res.ok || !data.hash) {
        throw new Error(data.error ?? `Relayer proxy HTTP ${res.status}`);
      }
      txHash = data.hash;
    } else {
      throw new Error("Relayer not configured");
    }

    const confirmed = await this.pollUntilConfirmed(txHash, method);
    return {
      hash: txHash,
      ledger: confirmed.ledger,
      mode: "relayer",
      cpuInsns,
      writeBytes,
      resourceFee,
      returnValue: confirmed.returnValue,
    };
  }

  private async pollUntilConfirmed(
    hash: string,
    label: string,
  ): Promise<{ ledger: number; returnValue?: xdr.ScVal }> {
    try {
      const res = await withRpcRetry(`poll:${label}`, () =>
        this.server.pollTransaction(hash, { attempts: 60 }),
      );
      if (res.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
        throw new SubmittedTxError(
          hash,
          `${label} failed on-chain (tx ${hash}, status ${res.status})`,
        );
      }
      return { ledger: res.ledger, returnValue: res.returnValue };
    } catch (err) {
      if (err instanceof SubmittedTxError) throw err;
      throw new SubmittedTxError(
        hash,
        `${label} submitted (tx ${hash}) but confirmation polling failed: ${String((err as Error)?.message ?? err)}`,
      );
    }
  }
}
