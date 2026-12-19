/**
 * Typed client for the Protocol 30 `OpalTreasuryVault` Soroban contract.
 */
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { encodeInvoiceAddress } from "./muxed.js";
import { cursorLedger, resolveSafeStartLedger } from "./confidential-core/chain/events.js";
import type { TxExecutionMetrics, OpalSigner, OpalTransport } from "./transport.js";

const NULL_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export interface VaultInvoice {
  id: bigint;
  muxedAddress: string;
  memoHashHex: string;
  expectedAmount: bigint;
  paidAmount: bigint;
  dueAt: number;
  createdAt: number;
  cancelled: boolean;
}

export interface VaultShieldBatch {
  batchId: bigint;
  treasury: string;
  amount: bigint;
  invoiceIds: bigint[];
  shieldedAt: number;
}

export interface VaultStats {
  liveBalance: bigint;
  totalCollectedHosted: bigint;
  totalShielded: bigint;
  totalPublicWithdrawn: bigint;
  batchCount: bigint;
  paused: boolean;
}

export interface VaultShieldEvent {
  txHash: string;
  ledger: number;
  batchId: bigint;
  treasury: string;
  amount: bigint;
  invoiceIds: bigint[];
  vaultBalanceAfter: bigint;
  createdAt?: string;
}

export interface VaultInvoiceCreatedEvent {
  txHash: string;
  ledger: number;
  invoiceId: bigint;
  muxedAddress: string;
  expectedAmount: bigint;
  dueAt: number;
  memoHashHex: string;
  createdAt?: string;
}

export interface VaultInvoicePaidEvent {
  txHash: string;
  ledger: number;
  invoiceId: bigint;
  payer: string;
  amount: bigint;
  totalPaid: bigint;
  paidAt: number;
}

function bytesToHex(b: Uint8Array): string {
  return Array.from(b)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}

/** Deterministic SHA-256 memo hash (works in both Node and Browser via WebCrypto). */
export async function hashInvoiceMemo(memo: string): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(memo);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return new Uint8Array(digest);
}

export class OpalVaultClient {
  readonly transport: OpalTransport;
  readonly vaultId: string;
  readonly underlyingSac: string;

  constructor(params: {
    transport: OpalTransport;
    vaultId: string;
    underlyingSac: string;
  }) {
    this.transport = params.transport;
    this.vaultId = params.vaultId;
    this.underlyingSac = params.underlyingSac;
  }

  /** Encodes the unique Protocol 30 CAP-84 `W...` deposit address for `invoiceId`. */
  invoiceAddress(invoiceId: bigint | number | string): string {
    return encodeInvoiceAddress(this.vaultId, invoiceId);
  }

  private async simulateRead(contractId: string, method: string, args: xdr.ScVal[]): Promise<xdr.ScVal> {
    const tx = new TransactionBuilder(new Account(NULL_ACCOUNT, "0"), {
      fee: BASE_FEE,
      networkPassphrase: this.transport.networkPassphrase,
    })
      .addOperation(new Contract(contractId).call(method, ...args))
      .setTimeout(30)
      .build();
    const sim = await this.transport.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      throw new Error(`simulate ${method} failed: ${sim.error}`);
    }
    if (!sim.result) {
      throw new Error(`simulate ${method} returned no result`);
    }
    return sim.result.retval;
  }

  async getConfig(): Promise<{
    admin: string;
    treasury: string;
    underlying: string;
    confidentialToken: string;
  }> {
    const rv = await this.simulateRead(this.vaultId, "get_config", []);
    const raw = scValToNative(rv) as {
      admin: string;
      treasury: string;
      underlying: string;
      confidential_token: string;
    };
    return {
      admin: String(raw.admin),
      treasury: String(raw.treasury),
      underlying: String(raw.underlying),
      confidentialToken: String(raw.confidential_token),
    };
  }

  async getStats(): Promise<VaultStats> {
    const rv = await this.simulateRead(this.vaultId, "stats", []);
    const raw = scValToNative(rv) as {
      live_balance: bigint;
      total_collected_hosted: bigint;
      total_shielded: bigint;
      total_public_withdrawn: bigint;
      batch_count: bigint;
      paused: boolean;
    };
    return {
      liveBalance: BigInt(raw.live_balance),
      totalCollectedHosted: BigInt(raw.total_collected_hosted),
      totalShielded: BigInt(raw.total_shielded),
      totalPublicWithdrawn: BigInt(raw.total_public_withdrawn),
      batchCount: BigInt(raw.batch_count),
      paused: Boolean(raw.paused),
    };
  }

  async getInvoice(invoiceId: bigint | number): Promise<VaultInvoice | null> {
    const rv = await this.simulateRead(this.vaultId, "get_invoice", [
      nativeToScVal(BigInt(invoiceId), { type: "u64" }),
    ]);
    if (rv.type === "scvVoid") return null;
    const raw = scValToNative(rv) as {
      id: bigint;
      memo_hash: Uint8Array;
      expected_amount: bigint;
      paid_amount: bigint;
      due_at: bigint;
      created_at: bigint;
      cancelled: boolean;
    };
    const id = BigInt(raw.id);
    return {
      id,
      muxedAddress: this.invoiceAddress(id),
      memoHashHex: bytesToHex(new Uint8Array(raw.memo_hash)),
      expectedAmount: BigInt(raw.expected_amount),
      paidAmount: BigInt(raw.paid_amount),
      dueAt: Number(raw.due_at),
      createdAt: Number(raw.created_at),
      cancelled: Boolean(raw.cancelled),
    };
  }

  async getBatch(batchId: bigint | number): Promise<VaultShieldBatch | null> {
    const rv = await this.simulateRead(this.vaultId, "get_batch", [
      nativeToScVal(BigInt(batchId), { type: "u64" }),
    ]);
    if (rv.type === "scvVoid") return null;
    const raw = scValToNative(rv) as {
      batch_id: bigint;
      treasury: string;
      amount: bigint;
      invoice_ids: bigint[];
      shielded_at: bigint;
    };
    return {
      batchId: BigInt(raw.batch_id),
      treasury: String(raw.treasury),
      amount: BigInt(raw.amount),
      invoiceIds: raw.invoice_ids.map((x) => BigInt(x)),
      shieldedAt: Number(raw.shielded_at),
    };
  }

  async getPublicTokenBalance(account: string): Promise<bigint> {
    const rv = await this.simulateRead(this.underlyingSac, "balance", [
      new Address(account).toScVal(),
    ]);
    return BigInt(scValToNative(rv));
  }

  async createInvoice(params: {
    invoiceId: bigint | number;
    expectedAmount: bigint;
    dueAt?: number;
    memo: string;
    signer: OpalSigner;
  }): Promise<TxExecutionMetrics> {
    const memoHash = await hashInvoiceMemo(params.memo);
    return this.transport.invokeContract({
      contractId: this.vaultId,
      method: "create_invoice",
      args: [
        nativeToScVal(BigInt(params.invoiceId), { type: "u64" }),
        nativeToScVal(params.expectedAmount, { type: "i128" }),
        nativeToScVal(BigInt(params.dueAt ?? 0), { type: "u64" }),
        xdr.ScVal.scvBytes(memoHash),
      ],
      signer: params.signer,
    });
  }

  /** Cancels an unpaid invoice on-chain so hosted checkout rejects late payments. */
  async cancelInvoice(params: {
    invoiceId: bigint | number;
    signer: OpalSigner;
  }): Promise<TxExecutionMetrics> {
    return this.transport.invokeContract({
      contractId: this.vaultId,
      method: "cancel_invoice",
      args: [nativeToScVal(BigInt(params.invoiceId), { type: "u64" })],
      signer: params.signer,
    });
  }

  /**
   * Hosted checkout payment via `OpalTreasuryVault.pay_invoice(from, W_addr, amount)`.
   * Enforces expiry, cancellation, and no-overpayment on-chain AND emits SAC `to_muxed_id`.
   */
  async payInvoiceHosted(params: {
    invoiceId: bigint | number;
    amount: bigint;
    signer: OpalSigner;
  }): Promise<TxExecutionMetrics> {
    const wAddr = this.invoiceAddress(params.invoiceId);
    return this.transport.invokeContract({
      contractId: this.vaultId,
      method: "pay_invoice",
      args: [
        new Address(params.signer.publicKey).toScVal(),
        Address.fromString(wAddr).toScVal(),
        nativeToScVal(params.amount, { type: "i128" }),
      ],
      signer: params.signer,
    });
  }

  /**
   * Raw universal wallet transfer directly to the CAP-84 `W...` address via
   * `SAC.transfer(from, W_addr, amount)` with ZERO custom vault ABI call.
   */
  async payInvoiceRawSac(params: {
    invoiceId: bigint | number;
    amount: bigint;
    signer: OpalSigner;
  }): Promise<TxExecutionMetrics> {
    const wAddr = this.invoiceAddress(params.invoiceId);
    return this.transport.invokeContract({
      contractId: this.underlyingSac,
      method: "transfer",
      args: [
        new Address(params.signer.publicKey).toScVal(),
        Address.fromString(wAddr).toScVal(),
        nativeToScVal(params.amount, { type: "i128" }),
      ],
      signer: params.signer,
    });
  }

  /** Transfers the underlying public SAC token (`oUSDC`) to any `G...`, `C...`, or `W...` address. */
  async transferUnderlying(params: {
    to: string;
    amount: bigint;
    signer: OpalSigner;
  }): Promise<TxExecutionMetrics> {
    return this.transport.invokeContract({
      contractId: this.underlyingSac,
      method: "transfer",
      args: [
        new Address(params.signer.publicKey).toScVal(),
        Address.fromString(params.to).toScVal(),
        nativeToScVal(params.amount, { type: "i128" }),
      ],
      signer: params.signer,
    });
  }

  /**
   * Prooflessly shields a pooled payroll budget from the vault's live SAC balance
   * (covering both raw `W...` transfers and hosted `pay_invoice` payments) directly
   * into the OpenZeppelin Confidential Token.
   */
  async shieldToPayroll(params: {
    amount: bigint;
    invoiceIds: Array<bigint | number>;
    signer: OpalSigner;
  }): Promise<TxExecutionMetrics> {
    const idsVec = xdr.ScVal.scvVec(
      params.invoiceIds.map((id) => nativeToScVal(BigInt(id), { type: "u64" })),
    );
    return this.transport.invokeContract({
      contractId: this.vaultId,
      method: "shield_to_payroll",
      args: [nativeToScVal(params.amount, { type: "i128" }), idsVec],
      signer: params.signer,
    });
  }

  async withdrawPublic(params: {
    to: string;
    amount: bigint;
    signer: OpalSigner;
  }): Promise<TxExecutionMetrics> {
    return this.transport.invokeContract({
      contractId: this.vaultId,
      method: "withdraw_public",
      args: [
        new Address(params.to).toScVal(),
        nativeToScVal(params.amount, { type: "i128" }),
      ],
      signer: params.signer,
    });
  }

  async setPaused(paused: boolean, signer: OpalSigner): Promise<TxExecutionMetrics> {
    return this.transport.invokeContract({
      contractId: this.vaultId,
      method: "set_paused",
      args: [xdr.ScVal.scvBool(paused)],
      signer,
    });
  }

  /** Fetches all on-chain `InvoiceCreated`, `InvoicePaid`, and `PayrollShielded` events. */
  async fetchVaultEvents(startLedger: number): Promise<{
    created: VaultInvoiceCreatedEvent[];
    paid: VaultInvoicePaidEvent[];
    shielded: VaultShieldEvent[];
  }> {
    const created: VaultInvoiceCreatedEvent[] = [];
    const paid: VaultInvoicePaidEvent[] = [];
    const shielded: VaultShieldEvent[] = [];

    const limit = 200;
    const { effectiveStartLedger } = await resolveSafeStartLedger(
      this.transport.server,
      startLedger,
    );
    let cursor: string | undefined;

    // Soroban RPC scans ~10k ledgers per request; keep paging until cursor catches up to latestLedger.
    for (let page = 0; page < 40; page++) {
      const req: rpc.Api.GetEventsRequest = cursor
        ? {
            cursor,
            filters: [{ type: "contract", contractIds: [this.vaultId] }],
            limit,
          }
        : {
            startLedger: effectiveStartLedger,
            filters: [{ type: "contract", contractIds: [this.vaultId] }],
            limit,
          };

      const res = await this.transport.server.getEvents(req);

      for (const ev of res.events ?? []) {
        const t0 = ev.topic[0];
        if (!t0 || t0.type !== "scvSymbol") continue;
        const name = t0.sym.toString();
        const val = scValToNative(ev.value) as Record<string, unknown>;
        if (name === "invoice_created") {
          const id = BigInt(scValToNative(ev.topic[1]!) as bigint);
          created.push({
            txHash: ev.txHash,
            ledger: ev.ledger,
            invoiceId: id,
            muxedAddress: this.invoiceAddress(id),
            expectedAmount: BigInt(val.expected_amount as bigint),
            dueAt: Number(val.due_at),
            memoHashHex: bytesToHex(new Uint8Array(val.memo_hash as Uint8Array)),
            createdAt: ev.ledgerClosedAt,
          });
        } else if (name === "invoice_paid") {
          const id = BigInt(scValToNative(ev.topic[1]!) as bigint);
          paid.push({
            txHash: ev.txHash,
            ledger: ev.ledger,
            invoiceId: id,
            payer: String(val.payer),
            amount: BigInt(val.amount as bigint),
            totalPaid: BigInt(val.total_paid as bigint),
            paidAt: Number(val.paid_at),
          });
        } else if (name === "payroll_shielded") {
          const batchId = BigInt(scValToNative(ev.topic[1]!) as bigint);
          shielded.push({
            txHash: ev.txHash,
            ledger: ev.ledger,
            batchId,
            treasury: String(val.treasury),
            amount: BigInt(val.amount as bigint),
            invoiceIds: (val.invoice_ids as bigint[]).map((x) => BigInt(x)),
            vaultBalanceAfter: BigInt(val.vault_balance_after as bigint),
            createdAt: ev.ledgerClosedAt,
          });
        }
      }

      const prevCursor = cursor;
      if (!res.cursor) break;
      if (cursorLedger(res.cursor) >= res.latestLedger) break;
      if (res.cursor === prevCursor) break;
      cursor = res.cursor;
    }

    return { created, paid, shielded };
  }
}
