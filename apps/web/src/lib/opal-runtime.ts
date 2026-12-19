/**
 * Browser runtime orchestrating Protocol 30 CAP-84 invoicing, proofless vault
 * shielding, client-side UltraHonk proving, event-reconstructed confidential
 * balances, Auditor X-Ray decryption, and ZK Employee Proof of Income.
 */
import {
  ChainClient,
  MemoryStore,
  OpalTransport,
  OpalVaultClient,
  StateEngine,
  TESTNET_DEPLOYMENT,
  addressToField,
  applyAuditorKeyToReport,
  buildReconciliationReport,
  buildTransferWitness,
  buildWithdrawWitness,
  deriveKeys,
  formatUsdc,
  generateRecipientKeys,
  invokeConfidentialMerge,
  invokeConfidentialTransfer,
  invokeConfidentialWithdraw,
  keypairOpalSigner,
  newDisclosureRequest,
  parseUsdc,
  pointFromBytes,
  proveRecipientDisclosure,
  recipientKeysFromSecret,
  verifyDisclosure,
  type ConnectedPasskeyWallet,
  type DisclosureBundle,
  type DisclosureRequest,
  type KeyPair,
  type OpalDeployment,
  type OpalPasskeyOptions,
  type OpalSigner,
  type ReconciliationReport,
  type SubmissionMode,
  type TransferEvent,
  type VaultInvoice,
} from "@opal/sdk";
import { getBrowserProver, getDiscloseRecipientVkPin } from "./prover";

export type ProgressCallback = (step: string) => void;

export interface InvoiceRecord {
  id: bigint;
  muxedAddress: string;
  expectedAmount: bigint;
  paidAmount: bigint;
  rawSacPaidAmount: bigint;
  effectivePaidAmount: bigint;
  status: "OPEN" | "PARTIAL" | "PAID" | "CANCELLED";
  rail: "RAW_SAC_W" | "HOSTED_VAULT" | "MIXED" | "UNPAID";
  dueAt: number;
  memoLabel: string;
  txHashes: string[];
}

export interface ConfidentialAccountSummary {
  name: string;
  role: string;
  publicKey: string;
  publicUsdcBalance: bigint;
  spendableConfidential: bigint;
  receivingConfidential: bigint;
  totalConfidential: bigint;
  /** Decrypted incoming paycheck amounts keyed by event cursor (decrypted locally using this account's view key). */
  paycheckAmounts: Record<string, bigint>;
}

/** Identifies automated CLI `npm run verify` test deposits so business invoices lead by default. */
export function isVerificationDeposit(inv: InvoiceRecord): boolean {
  return (
    inv.id >= 100000n &&
    (inv.memoLabel.startsWith("Direct Deposit #") ||
      inv.memoLabel.startsWith("Ad-hoc W-Address Deposit"))
  );
}

export interface WorkspaceSnapshot {
  deployment: OpalDeployment;
  submissionMode: "relayer" | "rpc";
  latestLedger: number;
  report: ReconciliationReport;
  invoices: InvoiceRecord[];
  company: ConfidentialAccountSummary;
  customerPublicBalance: bigint;
  employees: ConfidentialAccountSummary[];
  addressLabels: Record<string, string>;
}

export interface ProofOfIncomeArtifact {
  employeeName: string;
  employeePublicKey: string;
  txHash: string;
  ledger: number;
  proveMs: number;
  request: DisclosureRequest;
  bundle: DisclosureBundle;
  /** Demo convenience: verifier/landlord secret so judges can verify in 1 click. */
  verifierSecretHex: string;
}

const SEED_MEMOS: Record<string, string> = {
  "1001": "Q4 API Platform Retainer · Northstar Corp",
  "1002": "Enterprise Settlement Integration · Northstar Corp",
  "1003": "Dedicated Node SLA (Dec 2026) · Northstar Corp",
  "1004": "Q1 Security & Compliance Retainer · Northstar Corp",
};

const MEMO_STORAGE_KEY = "opal:invoice-memos:v1";

function loadMemoMap(): Record<string, string> {
  const base = { ...SEED_MEMOS };
  try {
    const raw = window.localStorage.getItem(MEMO_STORAGE_KEY);
    if (raw) Object.assign(base, JSON.parse(raw));
  } catch {
    // ignore storage failures
  }
  return base;
}

function saveMemo(invoiceId: bigint | number, memo: string): void {
  try {
    const cur = loadMemoMap();
    cur[String(invoiceId)] = memo;
    window.localStorage.setItem(MEMO_STORAGE_KEY, JSON.stringify(cur));
  } catch {
    // ignore
  }
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/i, "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export class OpalRuntime {
  readonly deployment: OpalDeployment = TESTNET_DEPLOYMENT;
  transport: OpalTransport;
  vault: OpalVaultClient;
  chainClient: ChainClient;
  submissionMode: "relayer" | "rpc" = "rpc";

  private readonly addrF: bigint;
  private readonly auditorPub;
  private readonly companyKeys: KeyPair;
  private readonly employeeKeys: KeyPair[];
  private readonly companyEngine: StateEngine;
  private readonly employeeEngines: StateEngine[];
  private readonly companySigner: OpalSigner;
  private readonly customerSigner: OpalSigner;
  private readonly employeeSigners: OpalSigner[];
  private initialized = false;

  constructor() {
    this.transport = new OpalTransport({
      rpcUrl: this.deployment.rpcUrl,
      networkPassphrase: this.deployment.networkPassphrase,
      feePayerSecret: this.deployment.sandbox.company.secretKey,
    });
    this.vault = new OpalVaultClient({
      transport: this.transport,
      vaultId: this.deployment.contracts.vault,
      underlyingSac: this.deployment.contracts.underlyingSac,
    });
    this.chainClient = new ChainClient({
      rpcUrl: this.deployment.rpcUrl,
      networkPassphrase: this.deployment.networkPassphrase,
      contracts: {
        token: this.deployment.contracts.confidentialToken,
        verifier: this.deployment.contracts.verifier,
        auditor: this.deployment.contracts.auditor,
      },
    });

    this.addrF = addressToField(this.deployment.contracts.confidentialToken);
    this.auditorPub = pointFromBytes(hexToBytes(this.deployment.sandbox.auditor.publicKeyHex));
    this.companyKeys = deriveKeys(
      BigInt("0x" + this.deployment.sandbox.company.confidentialSkHex),
      this.addrF,
    );
    this.employeeKeys = this.deployment.sandbox.employees.map((e) =>
      deriveKeys(BigInt("0x" + e.confidentialSkHex), this.addrF),
    );
    this.companyEngine = new StateEngine({
      client: this.chainClient,
      store: new MemoryStore(),
      keys: this.companyKeys,
      address: this.deployment.sandbox.company.publicKey,
      fromLedger: this.deployment.startLedger,
    });
    this.employeeEngines = this.deployment.sandbox.employees.map(
      (e, i) =>
        new StateEngine({
          client: this.chainClient,
          store: new MemoryStore(),
          keys: this.employeeKeys[i]!,
          address: e.publicKey,
          fromLedger: this.deployment.startLedger,
        }),
    );
    this.companySigner = keypairOpalSigner(
      this.deployment.sandbox.company.secretKey,
      this.deployment.networkPassphrase,
    );
    this.customerSigner = keypairOpalSigner(
      this.deployment.sandbox.customer.secretKey,
      this.deployment.networkPassphrase,
    );
    this.employeeSigners = this.deployment.sandbox.employees.map((e) =>
      keypairOpalSigner(e.secretKey, this.deployment.networkPassphrase),
    );
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    try {
      const res = await fetch("/api/relay");
      if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
        const data = (await res.json()) as { configured?: boolean };
        if (data.configured) {
          this.submissionMode = "relayer";
          this.transport = new OpalTransport({
            rpcUrl: this.deployment.rpcUrl,
            networkPassphrase: this.deployment.networkPassphrase,
            relayer: { proxyUrl: "/api/relay" },
            feePayerSecret: this.deployment.sandbox.company.secretKey,
          });
          this.vault = new OpalVaultClient({
            transport: this.transport,
            vaultId: this.deployment.contracts.vault,
            underlyingSac: this.deployment.contracts.underlyingSac,
          });
        }
      }
    } catch {
      this.submissionMode = "rpc";
    }
  }

  getPasskeyOptions(): OpalPasskeyOptions {
    if (this.submissionMode === "relayer") {
      return {
        rpcUrl: this.deployment.rpcUrl,
        networkPassphrase: this.deployment.networkPassphrase,
        relayerUrl: "/api/relay",
      };
    }
    return {
      rpcUrl: this.deployment.rpcUrl,
      networkPassphrase: this.deployment.networkPassphrase,
      deployerSecret: this.deployment.sandbox.company.secretKey,
    };
  }

  /**
   * Executes a real WebAuthn FaceID/TouchID-signed CAP-84 `W...` invoice payment
   * from a connected Passkey Smart Account (`C...`) into `OpalTreasuryVault`:
   *   1. Funds `C_passkey` with $10.00 Testnet oUSDC from the sandbox customer
   *   2. Prompts WebAuthn P-256 signing for `oUSDC_SAC.transfer(C_passkey -> W_invoice, $10.00)`
   *   3. Submits via OpenZeppelin Relayer Channels (or local Testnet RPC sponsor)
   */
  async testPasskeyCap84Payment(params: {
    wallet: ConnectedPasskeyWallet;
    onProgress?: ProgressCallback;
  }): Promise<{
    txHash: string;
    fundingTxHash: string;
    invoiceId: bigint;
    muxedAddress: string;
    cpuInsns?: number;
    mode: SubmissionMode;
  }> {
    await this.init();
    const amount = parseUsdc(10);
    const invoiceId = BigInt(80000 + Math.floor(Math.random() * 19000));
    const muxedAddress = this.vault.invoiceAddress(invoiceId);

    params.onProgress?.("1/2 Funding your Passkey Smart Account with $10.00 Testnet oUSDC…");
    const funding = await this.vault.transferUnderlying({
      to: params.wallet.contractId,
      amount,
      signer: this.customerSigner,
    });

    params.onProgress?.("2/2 Approve with FaceID or TouchID to pay CAP-84 invoice on Stellar…");
    const payment = await this.vault.payInvoiceRawSac({
      invoiceId,
      amount,
      signer: params.wallet.signer,
    });
    saveMemo(invoiceId, `Passkey Smart Account Test Payment #${invoiceId.toString()}`);

    return {
      txHash: payment.hash,
      fundingTxHash: funding.hash,
      invoiceId,
      muxedAddress,
      cpuInsns: payment.cpuInsns,
      mode: payment.mode,
    };
  }

  getAddressLabels(): Record<string, string> {
    const labels: Record<string, string> = {
      [this.deployment.contracts.vault]: "Opal Treasury Vault (C...)",
      [this.deployment.sandbox.company.publicKey]: this.deployment.sandbox.company.name,
      [this.deployment.sandbox.customer.publicKey]: this.deployment.sandbox.customer.name,
    };
    for (const emp of this.deployment.sandbox.employees) {
      labels[emp.publicKey] = `${emp.name} (${emp.role})`;
    }
    return labels;
  }

  private parseAuditorKey(auditorViewKeyHex?: string): bigint | undefined {
    if (!auditorViewKeyHex || auditorViewKeyHex.trim().length === 0) return undefined;
    const clean = auditorViewKeyHex.trim().replace(/^0x/i, "");
    if (!/^[0-9a-f]{64}$/i.test(clean)) {
      throw new Error("Auditor View Key must be a 64-character hex scalar");
    }
    return BigInt("0x" + clean);
  }

  /**
   * Instant in-memory Grumpkin decryption (< 90ms, zero network round-trips) for
   * toggling between Public Ledger View and Opal Auditor View on live Testnet events.
   */
  applyAuditorKey(snapshot: WorkspaceSnapshot, auditorViewKeyHex?: string): WorkspaceSnapshot {
    const auditorSk = this.parseAuditorKey(auditorViewKeyHex);
    return {
      ...snapshot,
      report: applyAuditorKeyToReport(snapshot.report, auditorSk),
    };
  }

  async loadWorkspace(auditorViewKeyHex?: string): Promise<WorkspaceSnapshot> {
    await this.init();

    const auditorSk = this.parseAuditorKey(auditorViewKeyHex);

    const [
      latestLedger,
      report,
      companyPubBal,
      customerPubBal,
      empPubBals,
      companyConf,
      empConfs,
    ] = await Promise.all([
      this.chainClient.latestLedger(),
      buildReconciliationReport({
        vaultClient: this.vault,
        chainClient: this.chainClient,
        startLedger: this.deployment.startLedger,
        auditorSk,
      }),
      this.vault.getPublicTokenBalance(this.deployment.sandbox.company.publicKey),
      this.vault.getPublicTokenBalance(this.deployment.sandbox.customer.publicKey),
      Promise.all(
        this.deployment.sandbox.employees.map((e) => this.vault.getPublicTokenBalance(e.publicKey)),
      ),
      this.companyEngine.sync(),
      Promise.all(this.employeeEngines.map((engine) => engine.sync())),
    ]);

    const vaultEvents = report.vaultEvents;

    // Build complete unified invoice list from both Vault `invoice_created` and raw SAC `to_muxed_id` deposits!
    const memos = loadMemoMap();
    const invoiceIds = new Set<string>();
    for (const c of vaultEvents.created) invoiceIds.add(c.invoiceId.toString());
    for (const d of report.inboundMuxedDeposits) invoiceIds.add(d.invoiceId.toString());

    const hostedTxByInvoice = new Map<string, Set<string>>();
    for (const p of vaultEvents.paid) {
      const k = p.invoiceId.toString();
      if (!hostedTxByInvoice.has(k)) hostedTxByInvoice.set(k, new Set());
      hostedTxByInvoice.get(k)!.add(p.txHash);
    }

    const sacDepositsByInvoice = new Map<string, { total: bigint; txs: string[] }>();
    for (const d of report.inboundMuxedDeposits) {
      const k = d.invoiceId.toString();
      const cur = sacDepositsByInvoice.get(k) ?? { total: 0n, txs: [] };
      cur.total += d.amount;
      cur.txs.push(d.txHash);
      sacDepositsByInvoice.set(k, cur);
    }

    const sortedIds = Array.from(invoiceIds)
      .map((s) => BigInt(s))
      .sort((a, b) => (a < b ? 1 : -1));

    const onChainInvoices = await Promise.all(
      sortedIds.map((id) => this.vault.getInvoice(id).catch(() => null)),
    );

    const invoices: InvoiceRecord[] = sortedIds.map((id, idx) => {
      const k = id.toString();
      const onChain: VaultInvoice | null = onChainInvoices[idx] ?? null;
      const sacInfo = sacDepositsByInvoice.get(k) ?? { total: 0n, txs: [] };
      const hostedSet = hostedTxByInvoice.get(k) ?? new Set<string>();

      const expectedAmount = onChain?.expectedAmount ?? sacInfo.total;
      const hostedPaid = onChain?.paidAmount ?? 0n;
      const sacTotal = sacInfo.total;
      const rawOnly = sacTotal > hostedPaid ? sacTotal - hostedPaid : 0n;
      const effectivePaid = sacTotal > hostedPaid ? sacTotal : hostedPaid;

      let rail: InvoiceRecord["rail"] = "UNPAID";
      if (effectivePaid > 0n) {
        if (rawOnly > 0n && hostedPaid > 0n) rail = "MIXED";
        else if (rawOnly > 0n || hostedSet.size === 0) rail = "RAW_SAC_W";
        else rail = "HOSTED_VAULT";
      }

      let status: InvoiceRecord["status"] = "OPEN";
      if (onChain?.cancelled) status = "CANCELLED";
      else if (expectedAmount > 0n && effectivePaid >= expectedAmount) status = "PAID";
      else if (effectivePaid > 0n) status = "PARTIAL";

      return {
        id,
        muxedAddress: this.vault.invoiceAddress(id),
        expectedAmount,
        paidAmount: hostedPaid,
        rawSacPaidAmount: rawOnly,
        effectivePaidAmount: effectivePaid,
        status,
        rail,
        dueAt: onChain?.dueAt ?? 0,
        memoLabel: memos[k] ?? (onChain ? `Invoice #${k}` : `Direct Deposit #${k}`),
        txHashes: sacInfo.txs,
      };
    });

    const company: ConfidentialAccountSummary = {
      name: this.deployment.sandbox.company.name,
      role: "Treasury Admin",
      publicKey: this.deployment.sandbox.company.publicKey,
      publicUsdcBalance: companyPubBal,
      spendableConfidential: companyConf.spendable.v,
      receivingConfidential: companyConf.receiving.v,
      totalConfidential: companyConf.spendable.v + companyConf.receiving.v,
      paycheckAmounts: {},
    };

    const employees: ConfidentialAccountSummary[] = this.deployment.sandbox.employees.map(
      (emp, i) => {
        const engine = this.employeeEngines[i]!;
        const paycheckAmounts: Record<string, bigint> = {};
        for (const entry of report.payrollEntries) {
          if (entry.rawEvent.type === "transfer" && entry.to === emp.publicKey) {
            const { vTransfer } = engine.decryptIncoming(
              entry.rawEvent.rE,
              entry.rawEvent.vTilde,
              entry.rawEvent.sigma,
            );
            paycheckAmounts[entry.cursor] = vTransfer;
          }
        }
        return {
          name: emp.name,
          role: emp.role,
          publicKey: emp.publicKey,
          publicUsdcBalance: empPubBals[i] ?? 0n,
          spendableConfidential: empConfs[i]!.spendable.v,
          receivingConfidential: empConfs[i]!.receiving.v,
          totalConfidential: empConfs[i]!.spendable.v + empConfs[i]!.receiving.v,
          paycheckAmounts,
        };
      },
    );

    return {
      deployment: this.deployment,
      submissionMode: this.submissionMode,
      latestLedger,
      report,
      invoices,
      company,
      customerPublicBalance: customerPubBal,
      employees,
      addressLabels: this.getAddressLabels(),
    };
  }

  async createInvoice(params: {
    invoiceId: number;
    amountUsdc: string;
    dueDays: number;
    memo: string;
    onProgress?: ProgressCallback;
  }) {
    await this.init();
    params.onProgress?.("Submitting CAP-84 invoice to OpalTreasuryVault...");
    const amount = parseUsdc(params.amountUsdc);
    const dueAt =
      params.dueDays > 0 ? Math.floor(Date.now() / 1000) + params.dueDays * 86400 : 0;
    const res = await this.vault.createInvoice({
      invoiceId: params.invoiceId,
      expectedAmount: amount,
      dueAt,
      memo: params.memo,
      signer: this.companySigner,
    });
    saveMemo(params.invoiceId, params.memo);
    return {
      ...res,
      muxedAddress: this.vault.invoiceAddress(params.invoiceId),
    };
  }

  async cancelInvoice(params: { invoiceId: bigint; onProgress?: ProgressCallback }) {
    await this.init();
    params.onProgress?.(`Cancelling invoice #${params.invoiceId.toString()} on OpalTreasuryVault…`);
    return this.vault.cancelInvoice({
      invoiceId: params.invoiceId,
      signer: this.companySigner,
    });
  }

  async payInvoice(params: {
    invoiceId: bigint;
    amountUsdc: string;
    rail: "raw_sac" | "hosted";
    onProgress?: ProgressCallback;
  }) {
    await this.init();
    const amount = parseUsdc(params.amountUsdc);
    if (params.rail === "raw_sac") {
      params.onProgress?.(
        `Sending ${formatUsdc(amount)} via raw oUSDC_SAC.transfer directly to CAP-84 W-address...`,
      );
      return this.vault.payInvoiceRawSac({
        invoiceId: params.invoiceId,
        amount,
        signer: this.customerSigner,
      });
    }
    params.onProgress?.(
      `Paying ${formatUsdc(amount)} via hosted OpalTreasuryVault.pay_invoice (expiry + cap enforced)...`,
    );
    return this.vault.payInvoiceHosted({
      invoiceId: params.invoiceId,
      amount,
      signer: this.customerSigner,
    });
  }

  async shieldToPayroll(params: {
    amountUsdc: string;
    invoiceIds: bigint[];
    onProgress?: ProgressCallback;
  }) {
    await this.init();
    const amount = parseUsdc(params.amountUsdc);
    params.onProgress?.(
      `1/2 Prooflessly shielding ${formatUsdc(amount)} from OpalTreasuryVault into Confidential oUSDC...`,
    );
    const shieldRes = await this.vault.shieldToPayroll({
      amount,
      invoiceIds: params.invoiceIds,
      signer: this.companySigner,
    });
    params.onProgress?.("2/2 Consolidating shielded funds into spendable payroll pool...");
    const mergeRes = await invokeConfidentialMerge({
      transport: this.transport,
      tokenContractId: this.deployment.contracts.confidentialToken,
      signer: this.companySigner,
      account: this.deployment.sandbox.company.publicKey,
    });
    return { shieldRes, mergeRes };
  }

  async sendConfidentialPayout(params: {
    employeeIndex: number;
    amountUsdc: string;
    onProgress?: ProgressCallback;
  }) {
    await this.init();
    const amount = parseUsdc(params.amountUsdc);
    const emp = this.deployment.sandbox.employees[params.employeeIndex];
    const empKeys = this.employeeKeys[params.employeeIndex];
    if (!emp || !empKeys) throw new Error("Unknown recipient");

    params.onProgress?.("1/4 Syncing confidential commitment opening from Stellar Testnet events...");
    let state = await this.companyEngine.sync();

    if (state.receiving.v > 0n) {
      params.onProgress?.("2/4 Auto-merging incoming shielded funds into spendable pool...");
      await invokeConfidentialMerge({
        transport: this.transport,
        tokenContractId: this.deployment.contracts.confidentialToken,
        signer: this.companySigner,
        account: this.deployment.sandbox.company.publicKey,
      });
      state = await this.companyEngine.sync();
    }

    if (state.spendable.v < amount) {
      throw new Error(
        `Insufficient shielded payroll balance (${formatUsdc(state.spendable.v)} available, need ${formatUsdc(amount)}). Shield more vault revenue first.`,
      );
    }

    params.onProgress?.("3/4 Generating UltraHonk zero-knowledge proof in browser WASM...");
    const witness = buildTransferWitness({
      keys: this.companyKeys,
      v: state.spendable.v,
      r: state.spendable.r,
      amount,
      pvkB: empKeys.PVK,
      kAudR: this.auditorPub,
      kAudS: this.auditorPub,
    });
    const prover = await getBrowserProver("transfer");
    const t0 = performance.now();
    const { proof } = await prover.prove(witness.inputs);
    const proveMs = Math.round(performance.now() - t0);

    params.onProgress?.(
      `4/4 Proof generated in ${(proveMs / 1000).toFixed(2)}s — verifying on Protocol 30 Testnet...`,
    );
    const txRes = await invokeConfidentialTransfer({
      transport: this.transport,
      tokenContractId: this.deployment.contracts.confidentialToken,
      signer: this.companySigner,
      from: this.deployment.sandbox.company.publicKey,
      to: emp.publicKey,
      witness,
      proof,
    });
    return { ...txRes, proveMs };
  }

  async withdrawEmployeeConfidential(params: {
    employeeIndex: number;
    amountUsdc: string;
    onProgress?: ProgressCallback;
  }) {
    await this.init();
    const amount = parseUsdc(params.amountUsdc);
    const emp = this.deployment.sandbox.employees[params.employeeIndex];
    const empKeys = this.employeeKeys[params.employeeIndex];
    const empEngine = this.employeeEngines[params.employeeIndex];
    const empSigner = this.employeeSigners[params.employeeIndex];
    if (!emp || !empKeys || !empEngine || !empSigner) throw new Error("Unknown employee");

    params.onProgress?.("1/4 Reconstructing private balance from Testnet events...");
    let state = await empEngine.sync();
    if (state.receiving.v > 0n) {
      params.onProgress?.("2/4 Auto-claiming incoming private payroll into spendable balance...");
      await invokeConfidentialMerge({
        transport: this.transport,
        tokenContractId: this.deployment.contracts.confidentialToken,
        signer: empSigner,
        account: emp.publicKey,
      });
      state = await empEngine.sync();
    }
    if (state.spendable.v < amount) {
      throw new Error(
        `Insufficient confidential balance (${formatUsdc(state.spendable.v)} available)`,
      );
    }

    params.onProgress?.("3/4 Generating UltraHonk withdrawal proof in browser WASM...");
    const witness = buildWithdrawWitness({
      keys: empKeys,
      v: state.spendable.v,
      r: state.spendable.r,
      amount,
      kAudS: this.auditorPub,
    });
    const prover = await getBrowserProver("withdraw");
    const t0 = performance.now();
    const { proof } = await prover.prove(witness.inputs);
    const proveMs = Math.round(performance.now() - t0);

    params.onProgress?.(
      `4/4 Proof ready (${(proveMs / 1000).toFixed(2)}s) — unshielding to public oUSDC on Testnet...`,
    );
    const txRes = await invokeConfidentialWithdraw({
      transport: this.transport,
      tokenContractId: this.deployment.contracts.confidentialToken,
      signer: empSigner,
      from: emp.publicKey,
      to: emp.publicKey,
      amount,
      witness,
      proof,
    });
    return { ...txRes, proveMs };
  }

  async generateProofOfIncome(params: {
    employeeIndex: number;
    event: TransferEvent;
    onProgress?: ProgressCallback;
  }): Promise<ProofOfIncomeArtifact> {
    await this.init();
    const emp = this.deployment.sandbox.employees[params.employeeIndex];
    const empKeys = this.employeeKeys[params.employeeIndex];
    if (!emp || !empKeys) throw new Error("Unknown employee");

    params.onProgress?.("Generating ZK Proof of Income (disclose_recipient, ZK UltraHonk)...");
    const verifierKeys = generateRecipientKeys();
    const request = newDisclosureRequest(verifierKeys);
    const prover = await getBrowserProver("disclose_recipient");
    const t0 = performance.now();
    const bundle = await proveRecipientDisclosure({
      keys: empKeys,
      event: params.event,
      request,
      prover,
    });
    const proveMs = Math.round(performance.now() - t0);

    return {
      employeeName: emp.name,
      employeePublicKey: emp.publicKey,
      txHash: params.event.txHash,
      ledger: params.event.ledger,
      proveMs,
      request,
      bundle,
      verifierSecretHex: verifierKeys.rR.toString(16).padStart(64, "0"),
    };
  }

  async verifyProofOfIncome(artifact: ProofOfIncomeArtifact): Promise<{
    amount: bigint;
    verifyMs: number;
    eventTxHash: string;
    ledger: number;
    steps: string[];
  }> {
    await this.init();
    const prover = await getBrowserProver("disclose_recipient");
    const vkPin = await getDiscloseRecipientVkPin();
    const t0 = performance.now();
    const keys = recipientKeysFromSecret(BigInt("0x" + artifact.verifierSecretHex));
    const result = await verifyDisclosure({
      client: this.chainClient,
      bundle: artifact.bundle,
      request: artifact.request,
      keys,
      prover,
      pinnedVk: vkPin.pinnedVk,
    });
    const verifyMs = Math.round(performance.now() - t0);
    return {
      amount: result.amount,
      verifyMs,
      eventTxHash: result.event.txHash,
      ledger: result.event.ledger,
      steps: result.steps,
    };
  }

  /**
   * Independent third-party verification of any pasted Opal Proof of Income JSON
   * bundle directly against live Stellar Protocol 30 Testnet state and pinned VK.
   */
  async verifyProofBundleJson(rawJson: string): Promise<{
    amount: bigint;
    verifyMs: number;
    eventTxHash: string;
    ledger: number;
    steps: string[];
  }> {
    let parsed: {
      request?: DisclosureRequest;
      bundle?: DisclosureBundle;
      verifierSecretHex?: string;
    };
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error("Invalid JSON — paste a complete Opal Proof of Income JSON bundle.");
    }
    if (!parsed?.request || !parsed?.bundle || typeof parsed.verifierSecretHex !== "string") {
      throw new Error(
        "Missing required proof fields (expected { request, bundle, verifierSecretHex }).",
      );
    }
    const cleanSecret = parsed.verifierSecretHex.trim().replace(/^0x/i, "");
    if (!/^[0-9a-f]{64}$/i.test(cleanSecret)) {
      throw new Error("Invalid verifierSecretHex — expected 64-character hex scalar.");
    }
    await this.init();
    const prover = await getBrowserProver("disclose_recipient");
    const vkPin = await getDiscloseRecipientVkPin();
    const t0 = performance.now();
    const keys = recipientKeysFromSecret(BigInt("0x" + cleanSecret));
    const result = await verifyDisclosure({
      client: this.chainClient,
      bundle: parsed.bundle,
      request: parsed.request,
      keys,
      prover,
      pinnedVk: vkPin.pinnedVk,
    });
    const verifyMs = Math.round(performance.now() - t0);
    return {
      amount: result.amount,
      verifyMs,
      eventTxHash: result.event.txHash,
      ledger: result.event.ledger,
      steps: result.steps,
    };
  }
}

export const opalRuntime = new OpalRuntime();
