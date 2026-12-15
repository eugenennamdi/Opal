import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CaretRight,
  PaperPlaneTilt,
  Plus,
  ShieldCheck,
} from "@phosphor-icons/react";
import { STELLAR_TESTNET, encodeInvoiceAddress, formatUsdc } from "@vire/sdk";
import type { InvoiceRecord, WorkspaceSnapshot } from "../lib/vire-runtime";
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
type RailFilter = "all" | "RAW_SAC_W" | "HOSTED_VAULT";

const DOCK_TABS: readonly SegmentOption<DockAction>[] = [
  { id: "pay", label: "Pay privately" },
  { id: "shield", label: "Shield budget" },
  { id: "invoice", label: "Issue invoice" },
];

export function CompanyView({
  snapshot,
  busy,
  inspectedInvoice,
  onInspectInvoice,
  onOpenAuditor,
  onCreateInvoice,
  onShield,
  onPayEmployee,
}: {
  snapshot: WorkspaceSnapshot;
  busy: boolean;
  inspectedInvoice: InvoiceRecord | null;
  onInspectInvoice: (inv: InvoiceRecord | null) => void;
  onOpenAuditor: () => void;
  onCreateInvoice: (p: {
    invoiceId: number;
    amountUsdc: string;
    dueDays: number;
    memo: string;
  }) => Promise<void>;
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
  const [railFilter, setRailFilter] = useState<RailFilter>("all");

  const nextIdSuggestion =
    snapshot.invoices.reduce((max, inv) => {
      const n = Number(inv.id);
      return n > max && n < 2000 ? n : max;
    }, 1003) + 1;

  const [invId, setInvId] = useState(String(nextIdSuggestion));
  const [invAmount, setInvAmount] = useState("4200");
  const [invMemo, setInvMemo] = useState("Q1 Infrastructure & Telemetry Retainer");
  const [invDueDays, setInvDueDays] = useState("14");

  const liveVaultNum = Number(snapshot.report.vaultStats.liveBalance) / 1e7;
  const [shieldAmount, setShieldAmount] = useState(
    liveVaultNum > 0 ? liveVaultNum.toFixed(2) : "3000",
  );

  const [empIdx, setEmpIdx] = useState(0);
  const [payAmount, setPayAmount] = useState("1250");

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

  const filteredInvoices = useMemo(() => {
    if (railFilter === "all") return snapshot.invoices;
    return snapshot.invoices.filter((i) => i.rail === railFilter);
  }, [snapshot.invoices, railFilter]);

  const totalActiveCapital =
    snapshot.report.vaultStats.liveBalance + snapshot.company.totalConfidential;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = Number(invId);
    if (!Number.isInteger(id) || id <= 0) return;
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
    await onShield({
      amountUsdc: shieldAmount,
      invoiceIds: paidInvoiceIds,
    });
  };

  const handlePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    await onPayEmployee({ employeeIndex: empIdx, amountUsdc: payAmount });
  };

  const setShieldPct = (pct: number) => {
    setShieldAmount((liveVaultNum * pct).toFixed(2));
  };

  return (
    <div className="vire-stagger space-y-7">
      {/* Verdict-First Treasury Header (Mercury × Stripe pattern) */}
      <div className="flex flex-col gap-5 border-b border-[#141413]/[0.07] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[540px]">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#7A7974]">
            {snapshot.company.name} · Protocol 30
          </p>
          <h1 className="font-editorial mt-2 text-[32px] font-normal text-[#141413] sm:text-[38px]">
            Collect on unique addresses.
            <br />
            Pay teams privately.
          </h1>
        </div>

        <div className="shrink-0 text-left lg:text-right">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
            Active Treasury Liquidity
          </p>
          <p className="tabular-nums mt-1.5 font-mono text-[30px] font-medium leading-none tracking-[-0.03em] text-[#141413]">
            {formatUsdc(totalActiveCapital)}
          </p>
        </div>
      </div>

      {/* Interactive SVG Closed-Loop Protocol 30 Flow Schematic */}
      <TreasuryFlowBar
        snapshot={snapshot}
        onSelectStage={(stage) => {
          if (stage === "auditor") {
            onOpenAuditor();
          } else {
            setDock(stage);
          }
        }}
      />

      {/* Main 12-Col Asymmetric Workspace: Left 7 Workhorse Ledger · Right 5 Action Dock */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Filterable Inbound Invoice Ledger (click row -> Slide-Over Inspector Sheet) */}
        <section className="vire-surface overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141413]/[0.07] px-5 py-3.5">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                Inbound invoice ledger
              </h2>
              <span className="font-mono text-xs text-[#7A7974]">{filteredInvoices.length}</span>
            </div>

            {/* Quiet Rail Filter Pills */}
            <div className="flex items-center gap-1 rounded-[7px] bg-[#F3F2EE] p-0.5 text-[11px]">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "RAW_SAC_W", label: "Raw W-SAC" },
                  { id: "HOSTED_VAULT", label: "Hosted" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRailFilter(f.id)}
                  className={cn(
                    "cursor-pointer rounded-[5px] px-2 py-0.5 font-medium transition-colors duration-150",
                    railFilter === f.id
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
            {filteredInvoices.slice(0, 8).map((inv) => (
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
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-mono text-xs font-medium text-[#141413]">
                      #{inv.id.toString()}
                    </span>
                    <span className="min-w-0 truncate text-[13px] text-[#2F2F2C]">
                      {inv.memoLabel}
                    </span>
                    <Tag
                      tone={
                        inv.status === "PAID"
                          ? "emerald"
                          : inv.status === "PARTIAL"
                            ? "amber"
                            : "neutral"
                      }
                      dot
                      className="shrink-0"
                    >
                      {inv.status === "PAID"
                        ? "Settled"
                        : inv.status === "PARTIAL"
                          ? "Partial"
                          : "Open"}
                    </Tag>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#7A7974]">
                    <span className="font-mono text-[#52514D]">
                      {inv.muxedAddress.slice(0, 10)}…{inv.muxedAddress.slice(-6)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {inv.rail === "RAW_SAC_W"
                        ? "Raw W-SAC"
                        : inv.rail === "HOSTED_VAULT"
                          ? "Hosted vault"
                          : inv.rail === "MIXED"
                            ? "Mixed rails"
                            : "Awaiting settlement"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="tabular-nums font-mono text-[13.5px] font-medium text-[#141413]">
                      {formatUsdc(
                        inv.effectivePaidAmount > 0n ? inv.effectivePaidAmount : inv.expectedAmount,
                      )}
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[#9A9993]">
                      {inv.txHashes[0] ? `${inv.txHashes[0].slice(0, 6)}…${inv.txHashes[0].slice(-4)}` : "Pending"}
                    </p>
                  </div>
                  <CaretRight
                    size={13}
                    weight="bold"
                    className="text-[#C4C3BD] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#141413]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-[#141413]/[0.06] bg-[#FBFBF9] px-5 py-2.5 text-[11px] text-[#8A8983]">
            Select any invoice row to inspect CAP-84 address anatomy and Stellar Testnet settlement details.
          </div>
        </section>

        {/* Right: Unified 3-Mode Treasury Action Dock */}
        <aside className="vire-surface p-5 lg:sticky lg:top-6 lg:col-span-5">
          <SegmentedControl
            ariaLabel="Treasury action"
            options={DOCK_TABS}
            value={dock}
            onChange={setDock}
            className="w-full"
          />

          {dock === "pay" && (
            <form onSubmit={handlePayroll} className="vire-enter mt-5 space-y-4">
              <div>
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Execute confidential payout
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#7A7974]">
                  Proves balance sufficiency client-side with Noir UltraHonk (~3s). Amount stays
                  encrypted on-chain and readable only to recipient and auditor.
                </p>
              </div>

              <div>
                <FieldLabel>Allowlisted recipient</FieldLabel>
                <Select value={empIdx} onChange={(e) => setEmpIdx(Number(e.target.value))}>
                  {snapshot.employees.map((emp, i) => (
                    <option key={emp.publicKey} value={i}>
                      {emp.name} — {emp.role}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <FieldLabel hint={`Pool: ${formatUsdc(snapshot.company.totalConfidential)}`}>
                  Payout amount
                </FieldLabel>
                <Input
                  type="text"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  suffix="vUSDC"
                  className="font-mono"
                />
              </div>

              {snapshot.company.totalConfidential <= 0n && (
                <div className="vire-surface-subtle flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs text-[#52514D]">
                  <span>Confidential pool is empty.</span>
                  <button
                    type="button"
                    onClick={() => setDock("shield")}
                    className="cursor-pointer font-medium text-[#141413] underline underline-offset-2 hover:text-[#0E6F4E]"
                  >
                    Shield funds first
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
                Prove & pay privately
              </Button>
            </form>
          )}

          {dock === "shield" && (
            <form onSubmit={handleShield} className="vire-enter mt-5 space-y-4">
              <div>
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Pool & shield payroll budget
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#7A7974]">
                  Moves one lump sum from the public vault into Confidential vUSDC without a proof,
                  breaking 1:1 invoice-to-salary correlation.
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#52514D]">Lump-sum amount</span>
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
                        className="vire-press cursor-pointer rounded-[5px] bg-[#F3F2EE] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#52514D] hover:bg-[#E7E5DF] hover:text-[#141413] disabled:opacity-40"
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
                  onChange={(e) => setShieldAmount(e.target.value)}
                  suffix="vUSDC"
                  className="font-mono"
                />
              </div>

              <div className="vire-surface-subtle flex items-center justify-between px-3.5 py-2.5 text-xs">
                <span className="text-[#7A7974]">Available in public vault</span>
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
                Shield pooled budget
                <ArrowRight size={13} weight="bold" />
              </Button>
            </form>
          )}

          {dock === "invoice" && (
            <form onSubmit={handleCreate} className="vire-enter mt-5 space-y-4">
              <div>
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Issue CAP-84 muxed invoice
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#7A7974]">
                  Derives a unique Protocol 30 <code className="font-mono text-[#141413]">W…</code>{" "}
                  deposit address on your single vault with zero per-invoice contract deploys.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Invoice ID (u64)</FieldLabel>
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
                    suffix="vUSDC"
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <FieldLabel>Memo (SHA-256 anchored)</FieldLabel>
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
                <div className="vire-surface-subtle flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <span className="text-[#7A7974]">Derived W-address</span>
                  <CopyChip
                    value={derivedWPreview}
                    display={`${derivedWPreview.slice(0, 10)}…${derivedWPreview.slice(-6)}`}
                  />
                </div>
              )}

              <Button type="submit" size="lg" disabled={busy} className="w-full">
                <Plus size={14} weight="bold" />
                Issue W-address invoice
              </Button>
            </form>
          )}
        </aside>
      </div>

      {/* Stripe / Mercury Slide-Over Invoice Inspector Sheet */}
      <InspectorSheet
        open={Boolean(inspectedInvoice)}
        onOpenChange={(open) => !open && onInspectInvoice(null)}
        eyebrow="CAP-84 Invoice Inspector"
        title={inspectedInvoice ? `Invoice #${inspectedInvoice.id.toString()}` : ""}
        subtitle={inspectedInvoice?.memoLabel}
      >
        {inspectedInvoice && (
          <div className="space-y-6">
            <div className="flex items-end justify-between rounded-[10px] bg-[#F7F6F2] p-4 shadow-[inset_0_0_0_1px_rgba(20,20,19,0.06)]">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
                  Effective settled amount
                </p>
                <p className="tabular-nums mt-1 font-mono text-[26px] font-medium text-[#141413]">
                  {formatUsdc(
                    inspectedInvoice.effectivePaidAmount > 0n
                      ? inspectedInvoice.effectivePaidAmount
                      : inspectedInvoice.expectedAmount,
                  )}
                </p>
              </div>
              <Tag
                tone={
                  inspectedInvoice.status === "PAID"
                    ? "emerald"
                    : inspectedInvoice.status === "PARTIAL"
                      ? "amber"
                      : "neutral"
                }
                dot
              >
                {inspectedInvoice.status === "PAID"
                  ? "Settled"
                  : inspectedInvoice.status === "PARTIAL"
                    ? "Partial"
                    : "Open"}
              </Tag>
            </div>

            <div className="space-y-3 text-xs">
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#7A7974]">
                Protocol 30 CAP-84 Routing Anatomy
              </p>
              <div className="space-y-2.5 rounded-[10px] border border-[#141413]/[0.07] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7A7974]">Base vault (C…)</span>
                  <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7A7974]">Muxed ID (u64)</span>
                  <span className="font-mono font-medium text-[#141413]">
                    #{inspectedInvoice.id.toString()}
                  </span>
                </div>
                <div className="border-t border-[#141413]/[0.06] pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[#7A7974]">Full CAP-84 deposit address (W…)</p>
                    <CopyChip value={inspectedInvoice.muxedAddress} display="Copy" />
                  </div>
                  <div className="mt-1.5 rounded-[7px] bg-[#F7F6F2] p-2.5 font-mono text-[11px] leading-relaxed break-all text-[#141413]">
                    {inspectedInvoice.muxedAddress}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#7A7974]">
                Rail Reconciliation
              </p>
              <div className="divide-y divide-[#141413]/[0.06] rounded-[10px] border border-[#141413]/[0.07]">
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">Settlement rail</span>
                  <span className="font-medium text-[#141413]">
                    {inspectedInvoice.rail === "RAW_SAC_W"
                      ? "Raw universal SAC transfer"
                      : inspectedInvoice.rail === "HOSTED_VAULT"
                        ? "Hosted VireVault.pay_invoice"
                        : inspectedInvoice.rail}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">Hosted vault recorded</span>
                  <span className="tabular-nums font-mono text-[#141413]">
                    {formatUsdc(inspectedInvoice.paidAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">Raw SAC event to_muxed_id</span>
                  <span className="tabular-nums font-mono text-[#141413]">
                    {formatUsdc(inspectedInvoice.rawSacPaidAmount)}
                  </span>
                </div>
              </div>
            </div>

            {inspectedInvoice.txHashes.length > 0 && (
              <div className="space-y-2.5">
                <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#7A7974]">
                  Stellar Testnet Transactions
                </p>
                {inspectedInvoice.txHashes.map((hash) => (
                  <a
                    key={hash}
                    href={`${STELLAR_TESTNET.explorerBaseUrl}/tx/${hash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="vire-press flex items-center justify-between rounded-[9px] bg-[#141413] px-4 py-2.5 text-xs font-medium text-[#F8F8F6] hover:bg-[#272724]"
                  >
                    <span className="font-mono">
                      {hash.slice(0, 12)}…{hash.slice(-10)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      Stellar Expert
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
