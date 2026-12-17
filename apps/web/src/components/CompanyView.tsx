import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CaretDown,
  CaretRight,
  PaperPlaneTilt,
  Plus,
  ShieldCheck,
  Warning,
  XCircle,
} from "@phosphor-icons/react";
import { STELLAR_TESTNET, encodeInvoiceAddress, formatUsdc, parseUsdc } from "@opal/sdk";
import {
  isVerificationDeposit,
  type InvoiceRecord,
  type WorkspaceSnapshot,
} from "../lib/opal-runtime";
import {
  Button,
  CopyChip,
  FieldLabel,
  Input,
  InspectorSheet,
  SegmentedControl,
  Select,
  Tag,
  type SegmentOption,
} from "./ui/primitives";
import { TreasuryFlowBar } from "./TreasuryFlowBar";
import { cn } from "../lib/utils";

type DockAction = "pay" | "shield" | "invoice";
type InvoiceFilter = "all" | "PAID" | "OPEN";

const DOCK_TABS: readonly SegmentOption<DockAction>[] = [
  { id: "pay", label: "Pay team" },
  { id: "shield", label: "Fund payroll" },
  { id: "invoice", label: "New invoice" },
];

function formatDueLabel(dueAt: number): string | null {
  if (!dueAt || dueAt <= 0) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  const diffSec = dueAt - nowSec;
  if (diffSec <= 0) return "Past due";
  const days = Math.ceil(diffSec / 86400);
  return days <= 1 ? "Due in <1d" : `Due in ${days}d`;
}

export function CompanyView({
  snapshot,
  busy,
  inspectorMode,
  inspectedInvoice,
  dockRequest,
  onInspectInvoice,
  onOpenAuditor,
  onOpenInvoices,
  onCreateInvoice,
  onCancelInvoice,
  onShield,
  onPayEmployee,
}: {
  snapshot: WorkspaceSnapshot;
  busy: boolean;
  inspectorMode: boolean;
  inspectedInvoice: InvoiceRecord | null;
  dockRequest?: { tab: DockAction; seq: number } | null;
  onInspectInvoice: (inv: InvoiceRecord | null) => void;
  onOpenAuditor: () => void;
  onOpenInvoices: () => void;
  onCreateInvoice: (p: {
    invoiceId: number;
    amountUsdc: string;
    dueDays: number;
    memo: string;
  }) => Promise<void>;
  onCancelInvoice: (invoiceId: bigint) => Promise<void>;
  onShield: (p: { amountUsdc: string; invoiceIds: bigint[] }) => Promise<void>;
  onPayEmployee: (p: { employeeIndex: number; amountUsdc: string }) => Promise<void>;
}) {
  const initialDock: DockAction =
    snapshot.company.totalConfidential > 0n
      ? "pay"
      : snapshot.report.vaultStats.liveBalance > 0n
        ? "shield"
        : "invoice";
  const [dock, setDock] = useState<DockAction>(initialDock);
  const [statusFilter, setStatusFilter] = useState<InvoiceFilter>("all");
  const [showTestDeposits, setShowTestDeposits] = useState(false);

  const nextIdSuggestion =
    snapshot.invoices.reduce((max, inv) => {
      const n = Number(inv.id);
      return n > max && n < 2000 ? n : max;
    }, 1003) + 1;

  const [invId, setInvId] = useState(String(nextIdSuggestion));
  const [invAmount, setInvAmount] = useState("4200");
  const [invMemo, setInvMemo] = useState("Q1 Infrastructure & Support Retainer — Northstar Corp");
  const [invDueDays, setInvDueDays] = useState("14");

  const liveVaultNum = Number(snapshot.report.vaultStats.liveBalance) / 1e7;
  const [shieldAmount, setShieldAmount] = useState(
    liveVaultNum > 0 ? liveVaultNum.toFixed(2) : "3000",
  );

  const [empIdx, setEmpIdx] = useState(0);
  const [payAmount, setPayAmount] = useState("1250");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<bigint | null>(null);

  useEffect(() => {
    if (dockRequest) {
      setDock(dockRequest.tab);
    }
  }, [dockRequest]);

  useEffect(() => {
    setConfirmCancelId(null);
  }, [inspectedInvoice?.id]);

  const liveInspectedInvoice = useMemo(
    () =>
      inspectedInvoice
        ? snapshot.invoices.find((i) => i.id === inspectedInvoice.id) ?? inspectedInvoice
        : null,
    [inspectedInvoice, snapshot.invoices],
  );

  useEffect(() => {
    setFormError(null);
  }, [dock]);

  useEffect(() => {
    if (liveVaultNum > 0) {
      setShieldAmount(liveVaultNum.toFixed(2));
    }
  }, [liveVaultNum]);

  useEffect(() => {
    const cur = Number(invId);
    if (!Number.isInteger(cur) || snapshot.invoices.some((i) => i.id === BigInt(cur))) {
      setInvId(String(nextIdSuggestion));
    }
  }, [nextIdSuggestion, snapshot.invoices, invId]);

  const paidInvoiceIds = snapshot.invoices
    .filter((i) => i.effectivePaidAmount > 0n)
    .slice(0, 6)
    .map((i) => i.id);

  const derivedWPreview = useMemo(() => {
    const parsed = Number(invId);
    if (!Number.isInteger(parsed) || parsed <= 0) return null;
    try {
      return encodeInvoiceAddress(snapshot.deployment.contracts.vault, BigInt(parsed));
    } catch {
      return null;
    }
  }, [invId, snapshot.deployment.contracts.vault]);

  // Separate real numbered client invoices from automated CLI verification test deposits
  const { clientInvoices, verificationDeposits } = useMemo(() => {
    const client: InvoiceRecord[] = [];
    const tests: InvoiceRecord[] = [];
    for (const inv of snapshot.invoices) {
      if (isVerificationDeposit(inv)) {
        tests.push(inv);
      } else {
        client.push(inv);
      }
    }
    return { clientInvoices: client, verificationDeposits: tests };
  }, [snapshot.invoices]);

  const visibleInvoices = useMemo(() => {
    const pool =
      showTestDeposits || inspectorMode
        ? [...clientInvoices, ...verificationDeposits]
        : clientInvoices;
    if (statusFilter === "all") return pool;
    if (statusFilter === "PAID") return pool.filter((i) => i.status === "PAID");
    return pool.filter((i) => i.status === "OPEN" || i.status === "PARTIAL");
  }, [clientInvoices, verificationDeposits, showTestDeposits, inspectorMode, statusFilter]);

  const totalActiveCapital =
    snapshot.report.vaultStats.liveBalance + snapshot.company.totalConfidential;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const id = Number(invId);
    if (!Number.isInteger(id) || id <= 0) {
      setFormError("Invoice number must be a positive whole number.");
      return;
    }
    if (snapshot.invoices.some((i) => i.id === BigInt(id))) {
      setFormError(`Invoice #${id} already exists. Choose a new number (e.g. #${nextIdSuggestion}).`);
      return;
    }
    let parsedAmt: bigint;
    try {
      parsedAmt = parseUsdc(invAmount);
    } catch {
      setFormError("Enter a valid dollar amount (e.g. 4200 or 4200.50).");
      return;
    }
    if (parsedAmt <= 0n) {
      setFormError("Invoice amount must be greater than $0.00.");
      return;
    }
    await onCreateInvoice({
      invoiceId: id,
      amountUsdc: invAmount,
      dueDays: Number(invDueDays) || 0,
      memo: invMemo.trim() || `Invoice #${id}`,
    });
    setInvId(String(id + 1));
  };

  const handleShield = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    let parsedAmt: bigint;
    try {
      parsedAmt = parseUsdc(shieldAmount);
    } catch {
      setFormError("Enter a valid dollar amount to move to private payroll.");
      return;
    }
    if (parsedAmt <= 0n) {
      setFormError("Amount must be greater than $0.00.");
      return;
    }
    if (parsedAmt > snapshot.report.vaultStats.liveBalance) {
      setFormError(
        `Exceeds operating balance (${formatUsdc(snapshot.report.vaultStats.liveBalance)} available).`,
      );
      return;
    }
    await onShield({
      amountUsdc: shieldAmount,
      invoiceIds: paidInvoiceIds,
    });
  };

  const handlePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    let parsedAmt: bigint;
    try {
      parsedAmt = parseUsdc(payAmount);
    } catch {
      setFormError("Enter a valid payout amount (e.g. 1250).");
      return;
    }
    if (parsedAmt <= 0n) {
      setFormError("Payout amount must be greater than $0.00.");
      return;
    }
    if (parsedAmt > snapshot.company.totalConfidential) {
      setFormError(
        `Exceeds private payroll balance (${formatUsdc(snapshot.company.totalConfidential)} available). Fund payroll first.`,
      );
      return;
    }
    await onPayEmployee({ employeeIndex: empIdx, amountUsdc: payAmount });
  };

  const setShieldPct = (pct: number) => {
    setShieldAmount((liveVaultNum * pct).toFixed(2));
  };

  return (
    <div className="opal-stagger space-y-7">
      {/* Verdict-First Business Header */}
      <div className="flex flex-col gap-5 border-b border-[#141413]/[0.07] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[540px]">
          <p className="text-xs font-medium text-[#7A7974]">
            Opal Treasury · Meridian Labs
          </p>
          <h1 className="font-editorial mt-1.5 text-[32px] font-normal text-[#141413] sm:text-[38px]">
            Invoice clients normally.
            <br />
            Pay your team privately.
          </h1>
        </div>

        <div className="shrink-0 text-left lg:text-right">
          <p className="text-xs font-medium text-[#7A7974]">Total available balance</p>
          <p className="tabular-nums mt-1.5 font-mono text-[30px] font-medium leading-none tracking-[-0.03em] text-[#141413]">
            {formatUsdc(totalActiveCapital)}
          </p>
        </div>
      </div>

      {/* On-chain Emergency Pause Warning */}
      {snapshot.report.vaultStats.paused && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-[10px] border border-[#9A5B13]/20 bg-[#FDF5E7] px-4 py-3 text-xs text-[#9A5B13]"
        >
          <Warning size={16} weight="bold" className="shrink-0" />
          <span>
            <strong>Vault paused on-chain.</strong> Hosted invoice checkouts and payroll shielding
            are halted until the treasury admin unpauses the vault.
          </span>
        </div>
      )}

      {/* Interactive Capital Flow Bar */}
      <TreasuryFlowBar
        snapshot={snapshot}
        inspectorMode={inspectorMode}
        onSelectStage={(stage) => {
          if (stage === "auditor") {
            onOpenAuditor();
          } else {
            setDock(stage);
          }
        }}
      />

      {/* Main 12-Col Asymmetric Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Clean Client Invoices Ledger */}
        <section className="opal-surface overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141413]/[0.07] px-5 py-3.5">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                Client invoices
              </h2>
              <span className="font-mono text-xs text-[#7A7974]">{visibleInvoices.length}</span>
            </div>

            <div className="flex items-center gap-1 rounded-[7px] bg-[#F3F2EE] p-0.5 text-[11px]">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "PAID", label: "Paid" },
                  { id: "OPEN", label: "Open" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={cn(
                    "cursor-pointer rounded-[5px] px-2.5 py-0.5 font-medium transition-colors duration-150",
                    statusFilter === f.id
                      ? "bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.06)]"
                      : "text-[#7A7974] hover:text-[#141413]",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#141413]/[0.06]">
            {visibleInvoices.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-[#7A7974]">
                No invoices match this filter. Create a new invoice on the right.
              </div>
            ) : (
              visibleInvoices.slice(0, 8).map((inv) => {
                const [titlePart, clientPart] = inv.memoLabel.includes(" — ")
                  ? inv.memoLabel.split(" — ")
                  : [inv.memoLabel, null];
                return (
                <div
                  key={inv.id.toString()}
                  role="button"
                  tabIndex={0}
                  onClick={() => onInspectInvoice(inv)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onInspectInvoice(inv);
                    }
                  }}
                  className="group flex cursor-pointer items-center justify-between gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-[#FAF9F6]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="shrink-0 font-mono text-xs font-medium text-[#141413]">
                        #{inv.id.toString()}
                      </span>
                      <span className="min-w-0 truncate text-[13px] font-medium text-[#2F2F2C]">
                        {titlePart}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#7A7974]">
                      {clientPart && (
                        <>
                          <span className="font-medium text-[#52514D]">{clientPart}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>
                        {inv.status === "CANCELLED"
                          ? "Invoice cancelled"
                          : inv.rail === "RAW_SAC_W"
                            ? inspectorMode
                              ? "Raw W-SAC transfer"
                              : "Direct wallet transfer"
                            : inv.rail === "HOSTED_VAULT"
                              ? inspectorMode
                                ? "Hosted vault call"
                                : "Hosted invoice checkout"
                              : "Awaiting payment"}
                      </span>
                      {(inv.status === "OPEN" || inv.status === "PARTIAL") &&
                        formatDueLabel(inv.dueAt) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#9A5B13]">
                              {formatDueLabel(inv.dueAt)}
                            </span>
                          </>
                        )}
                      {inspectorMode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#52514D]">
                            {inv.muxedAddress.slice(0, 10)}…{inv.muxedAddress.slice(-6)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <Tag
                      tone={
                        inv.status === "PAID"
                          ? "emerald"
                          : inv.status === "PARTIAL"
                            ? "amber"
                            : inv.status === "OPEN"
                              ? "amber"
                              : "neutral"
                      }
                      dot
                      className="hidden sm:inline-flex"
                    >
                      {inv.status === "PAID"
                        ? "Paid"
                        : inv.status === "PARTIAL"
                          ? "Partial"
                          : inv.status === "CANCELLED"
                            ? "Cancelled"
                            : "Open"}
                    </Tag>
                    <div className="min-w-[82px] text-right">
                      <p
                        className={cn(
                          "tabular-nums font-mono text-[13.5px] font-medium",
                          inv.status === "CANCELLED"
                            ? "text-[#9A9993] line-through"
                            : "text-[#141413]",
                        )}
                      >
                        {formatUsdc(
                          inv.effectivePaidAmount > 0n
                            ? inv.effectivePaidAmount
                            : inv.expectedAmount,
                        )}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-[#9A9993]">
                        {inv.status === "PAID"
                          ? "View receipt"
                          : inv.status === "PARTIAL"
                            ? "Partial"
                            : inv.status === "CANCELLED"
                              ? "Cancelled"
                              : "Due"}
                      </p>
                    </div>
                    <CaretRight
                      size={13}
                      weight="bold"
                      className="text-[#C4C3BD] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#141413]"
                    />
                  </div>
                </div>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#141413]/[0.06] bg-[#FBFBF9] px-5 py-2.5 text-[11px] text-[#7A7974]">
            <span>Click any invoice to view deposit address &amp; settlement receipt.</span>
            {verificationDeposits.length > 0 && !inspectorMode && (
              <button
                type="button"
                onClick={() => setShowTestDeposits((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#52514D] hover:text-[#141413]"
              >
                <span>
                  {showTestDeposits
                    ? "Hide test deposits"
                    : `Show ${verificationDeposits.length} CLI test deposits`}
                </span>
                <CaretDown
                  size={11}
                  weight="bold"
                  className={cn("transition-transform duration-150", showTestDeposits && "rotate-180")}
                />
              </button>
            )}
          </div>
        </section>

        {/* Right 5 cols: Plain-English Move Money Action Dock */}
        <aside className="opal-surface p-5 lg:sticky lg:top-6 lg:col-span-5">
          <SegmentedControl
            ariaLabel="Business actions"
            options={DOCK_TABS}
            value={dock}
            onChange={setDock}
            className="w-full"
          />

          {/* Tab 1: Pay Team Privately */}
          {dock === "pay" && (
            <form onSubmit={handlePayroll} className="opal-enter mt-5 space-y-4">
              <div>
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Pay a team member privately
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#7A7974]">
                  {inspectorMode
                    ? "Generates a Noir UltraHonk proof in browser WASM (~3s). Amount is encrypted on-chain and visible only to recipient and auditor."
                    : "Sends instant stablecoin pay while keeping exact salary hidden on the public blockchain. Takes ~3 seconds."}
                </p>
              </div>

              <div>
                <FieldLabel>Team member or contractor</FieldLabel>
                <Select value={empIdx} onChange={(e) => setEmpIdx(Number(e.target.value))}>
                  {snapshot.employees.map((emp, i) => (
                    <option key={emp.publicKey} value={i}>
                      {emp.name} — {emp.role}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#52514D]">Payout amount</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] text-[#7A7974]">
                      Available: {formatUsdc(snapshot.company.totalConfidential)}
                    </span>
                    <button
                      type="button"
                      disabled={snapshot.company.totalConfidential <= 0n}
                      onClick={() =>
                        setPayAmount((Number(snapshot.company.totalConfidential) / 1e7).toFixed(2))
                      }
                      className="opal-press cursor-pointer rounded-[5px] bg-[#F3F2EE] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#52514D] hover:bg-[#E7E5DF] hover:text-[#141413] disabled:opacity-40"
                    >
                      Max
                    </button>
                  </div>
                </div>
                <Input
                  type="text"
                  required
                  value={payAmount}
                  onChange={(e) => {
                    setPayAmount(e.target.value);
                    setFormError(null);
                  }}
                  suffix="USD"
                  className="font-mono"
                />
              </div>

              {formError && (
                <p className="rounded-[7px] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
                  {formError}
                </p>
              )}

              {snapshot.company.totalConfidential <= 0n && (
                <div className="opal-surface-subtle flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs text-[#52514D]">
                  <span>Your private payroll balance is $0.00.</span>
                  <button
                    type="button"
                    onClick={() => setDock("shield")}
                    className="cursor-pointer font-medium text-[#141413] underline underline-offset-2 hover:text-[#0E6F4E]"
                  >
                    Fund payroll first
                  </button>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={busy || snapshot.company.totalConfidential <= 0n}
                className="w-full"
              >
                <PaperPlaneTilt size={14} weight="bold" />
                Pay {snapshot.employees[empIdx]?.name.split(" ")[0]} privately
              </Button>
            </form>
          )}

          {/* Tab 2: Fund Private Payroll */}
          {dock === "shield" && (
            <form onSubmit={handleShield} className="opal-enter mt-5 space-y-4">
              <div>
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Move operating funds to private payroll
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#7A7974]">
                  {inspectorMode
                    ? "Proofless homomorphic deposit from OpalTreasuryVault into Confidential oUSDC, pooling multiple invoices before payroll."
                    : "Transfer a lump-sum payroll budget out of public view so individual salaries can never be traced back to specific client invoices."}
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#52514D]">Payroll budget amount</span>
                  <div className="flex items-center gap-1">
                    {[
                      { label: "25%", pct: 0.25 },
                      { label: "50%", pct: 0.5 },
                      { label: "Max", pct: 1 },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        disabled={liveVaultNum <= 0}
                        onClick={() => setShieldPct(chip.pct)}
                        className="opal-press cursor-pointer rounded-[5px] bg-[#F3F2EE] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#52514D] hover:bg-[#E7E5DF] hover:text-[#141413] disabled:opacity-40"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  type="text"
                  required
                  value={shieldAmount}
                  onChange={(e) => {
                    setShieldAmount(e.target.value);
                    setFormError(null);
                  }}
                  suffix="USD"
                  className="font-mono"
                />
              </div>

              {formError && (
                <p className="rounded-[7px] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
                  {formError}
                </p>
              )}

              <div className="opal-surface-subtle flex items-center justify-between px-3.5 py-2.5 text-xs">
                <span className="text-[#7A7974]">Operating balance available</span>
                <span className="tabular-nums font-mono font-medium text-[#141413]">
                  {formatUsdc(snapshot.report.vaultStats.liveBalance)}
                </span>
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={busy || snapshot.report.vaultStats.liveBalance <= 0n}
                className="w-full"
              >
                <ShieldCheck size={15} weight="bold" />
                Fund private payroll
                <ArrowRight size={13} weight="bold" />
              </Button>
            </form>
          )}

          {/* Tab 3: Create Client Invoice */}
          {dock === "invoice" && (
            <form onSubmit={handleCreate} className="opal-enter mt-5 space-y-4">
              <div>
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Create a client invoice
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#7A7974]">
                  {inspectorMode
                    ? "Generates a deterministic Protocol 30 CAP-84 W… deposit address routed into your single OpalTreasuryVault."
                    : "Generates a unique deposit address for this client automatically routed straight into your business balance."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Invoice #</FieldLabel>
                  <Input
                    type="number"
                    min={1}
                    required
                    value={invId}
                    onChange={(e) => setInvId(e.target.value)}
                    className="font-mono"
                  />
                </div>
                <div>
                  <FieldLabel>Amount</FieldLabel>
                  <Input
                    type="text"
                    required
                    value={invAmount}
                    onChange={(e) => setInvAmount(e.target.value)}
                    suffix="USD"
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <FieldLabel>Description</FieldLabel>
                  <Input
                    type="text"
                    value={invMemo}
                    onChange={(e) => setInvMemo(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel>Due (days)</FieldLabel>
                  <Input
                    type="number"
                    min={0}
                    value={invDueDays}
                    onChange={(e) => setInvDueDays(e.target.value)}
                    className="font-mono"
                  />
                </div>
              </div>

              {derivedWPreview && (
                <div className="opal-surface-subtle flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <span className="text-[#7A7974]">
                    {inspectorMode ? "CAP-84 W-address" : "Unique deposit address"}
                  </span>
                  <CopyChip
                    value={derivedWPreview}
                    display={`${derivedWPreview.slice(0, 10)}…${derivedWPreview.slice(-6)}`}
                  />
                </div>
              )}

              {formError && (
                <p className="rounded-[7px] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
                  {formError}
                </p>
              )}

              <Button type="submit" size="lg" disabled={busy} className="w-full">
                <Plus size={14} weight="bold" />
                Create client invoice
              </Button>
            </form>
          )}
        </aside>
      </div>

      {/* Clean Slide-Over Invoice Receipt & Proof Drawer */}
      <InspectorSheet
        open={Boolean(liveInspectedInvoice)}
        onOpenChange={(open) => !open && onInspectInvoice(null)}
        eyebrow="Invoice receipt"
        title={liveInspectedInvoice ? `Invoice #${liveInspectedInvoice.id.toString()}` : ""}
        subtitle={liveInspectedInvoice?.memoLabel}
      >
        {liveInspectedInvoice && (
          <div className="space-y-6">
            <div className="flex items-end justify-between rounded-[10px] bg-[#F7F6F2] p-4 shadow-[inset_0_0_0_1px_rgba(20,20,19,0.06)]">
              <div>
                <p className="text-xs font-medium text-[#7A7974]">
                  {liveInspectedInvoice.status === "CANCELLED"
                    ? "Cancelled amount"
                    : liveInspectedInvoice.effectivePaidAmount > 0n
                      ? "Amount settled"
                      : "Amount due"}
                </p>
                <p
                  className={cn(
                    "tabular-nums mt-1 font-mono text-[26px] font-medium",
                    liveInspectedInvoice.status === "CANCELLED"
                      ? "text-[#9A9993] line-through"
                      : "text-[#141413]",
                  )}
                >
                  {formatUsdc(
                    liveInspectedInvoice.effectivePaidAmount > 0n
                      ? liveInspectedInvoice.effectivePaidAmount
                      : liveInspectedInvoice.expectedAmount,
                  )}
                </p>
              </div>
              <Tag
                tone={
                  liveInspectedInvoice.status === "PAID"
                    ? "emerald"
                    : liveInspectedInvoice.status === "PARTIAL" || liveInspectedInvoice.status === "OPEN"
                      ? "amber"
                      : "neutral"
                }
                dot
              >
                {liveInspectedInvoice.status === "PAID"
                  ? "Paid"
                  : liveInspectedInvoice.status === "PARTIAL"
                    ? "Partial"
                    : liveInspectedInvoice.status === "CANCELLED"
                      ? "Cancelled"
                      : "Open"}
              </Tag>
            </div>

            <div className="space-y-3 text-xs">
              <p className="font-medium text-[#141413]">Unique client deposit address</p>
              <div className="space-y-2.5 rounded-[10px] border border-[#141413]/[0.07] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[#7A7974]">
                    {inspectorMode
                      ? "CAP-84 muxed contract address (W…)"
                      : "Dedicated deposit address"}
                  </p>
                  <CopyChip value={liveInspectedInvoice.muxedAddress} display="Copy" />
                </div>
                <div className="rounded-[7px] bg-[#F7F6F2] p-2.5 font-mono text-[11px] leading-relaxed break-all text-[#141413]">
                  {liveInspectedInvoice.muxedAddress}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-[#141413]/[0.06] pt-2.5">
                  <span className="text-[#7A7974]">
                    {inspectorMode ? "Base vault contract (C_vault)" : "Routes into business account"}
                  </span>
                  <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <p className="font-medium text-[#141413]">Settlement details</p>
              <div className="divide-y divide-[#141413]/[0.06] rounded-[10px] border border-[#141413]/[0.07]">
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">Payment method</span>
                  <span className="font-medium text-[#141413]">
                    {liveInspectedInvoice.status === "CANCELLED"
                      ? "Cancelled on-chain"
                      : liveInspectedInvoice.rail === "RAW_SAC_W"
                        ? "Direct wallet transfer (W…)"
                        : liveInspectedInvoice.rail === "HOSTED_VAULT"
                          ? "Hosted invoice checkout"
                          : "Awaiting payment"}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">Invoice number</span>
                  <span className="font-mono text-[#141413]">
                    #{liveInspectedInvoice.id.toString()}
                  </span>
                </div>
                {formatDueLabel(liveInspectedInvoice.dueAt) &&
                  (liveInspectedInvoice.status === "OPEN" ||
                    liveInspectedInvoice.status === "PARTIAL") && (
                    <div className="flex items-center justify-between px-4 py-2.5">
                      <span className="text-[#7A7974]">Due window</span>
                      <span className="font-mono text-[#9A5B13]">
                        {formatDueLabel(liveInspectedInvoice.dueAt)}
                      </span>
                    </div>
                  )}
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">Total received</span>
                  <span className="tabular-nums font-mono text-[#141413]">
                    {formatUsdc(liveInspectedInvoice.effectivePaidAmount)}
                  </span>
                </div>
              </div>
            </div>

            {(liveInspectedInvoice.status === "OPEN" ||
              liveInspectedInvoice.status === "PARTIAL") && (
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#141413]">Invoice actions</p>
                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    size="md"
                    onClick={() => {
                      onInspectInvoice(null);
                      onOpenInvoices();
                    }}
                    className="w-full"
                  >
                    Open Client Checkout
                    <ArrowRight size={13} weight="bold" />
                  </Button>
                  {liveInspectedInvoice.status === "OPEN" &&
                    liveInspectedInvoice.effectivePaidAmount === 0n &&
                    (confirmCancelId === liveInspectedInvoice.id ? (
                      <div className="flex items-center gap-2 rounded-[9px] border border-[#B42318]/20 bg-[#FEF3F2] p-2.5">
                        <span className="flex-1 text-[11.5px] font-medium text-[#B42318]">
                          Cancel #{liveInspectedInvoice.id.toString()} on Stellar?
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => setConfirmCancelId(null)}
                        >
                          Keep
                        </Button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            await onCancelInvoice(liveInspectedInvoice.id);
                            setConfirmCancelId(null);
                          }}
                          className="opal-press inline-flex h-8 cursor-pointer items-center gap-1 rounded-[7px] bg-[#B42318] px-2.5 text-xs font-medium text-white hover:bg-[#912018] disabled:opacity-40"
                        >
                          Confirm cancel
                        </button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        disabled={busy}
                        onClick={() => setConfirmCancelId(liveInspectedInvoice.id)}
                        className="w-full text-[#B42318] hover:bg-[#FEF3F2]"
                      >
                        <XCircle size={14} weight="bold" />
                        Cancel invoice
                      </Button>
                    ))}
                </div>
              </div>
            )}

            {liveInspectedInvoice.txHashes.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#141413]">On-chain proof</p>
                {liveInspectedInvoice.txHashes.map((hash) => (
                  <a
                    key={hash}
                    href={`${STELLAR_TESTNET.explorerBaseUrl}/tx/${hash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="opal-press flex items-center justify-between rounded-[9px] bg-[#141413] px-4 py-2.5 text-xs font-medium text-[#F8F8F6] hover:bg-[#272724]"
                  >
                    <span className="font-mono">
                      {hash.slice(0, 12)}…{hash.slice(-10)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      Inspect on Stellar
                      <ArrowUpRight size={13} weight="bold" />
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </InspectorSheet>
    </div>
  );
}
