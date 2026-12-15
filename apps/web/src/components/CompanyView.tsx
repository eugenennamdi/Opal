import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  LockSimple,
  PaperPlaneTilt,
  Plus,
  ShieldCheck,
} from "@phosphor-icons/react";
import { encodeInvoiceAddress, formatUsdc } from "@vire/sdk";
import type { WorkspaceSnapshot } from "../lib/vire-runtime";
import {
  Button,
  CopyChip,
  FieldLabel,
  Input,
  SegmentedControl,
  Select,
  Tag,
  type SegmentOption,
} from "./ui/primitives";

type DockAction = "pay" | "shield" | "invoice";

const DOCK_TABS: readonly SegmentOption<DockAction>[] = [
  { id: "pay", label: "Pay privately" },
  { id: "shield", label: "Shield budget" },
  { id: "invoice", label: "Issue invoice" },
];

export function CompanyView({
  snapshot,
  busy,
  onCreateInvoice,
  onShield,
  onPayEmployee,
}: {
  snapshot: WorkspaceSnapshot;
  busy: boolean;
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

  const totalCapital =
    snapshot.report.vaultStats.liveBalance + snapshot.company.totalConfidential;
  const shieldedRatio =
    snapshot.report.totals.totalInboundMuxed > 0n
      ? Math.min(
          100,
          Math.round(
            (Number(snapshot.report.vaultStats.totalShielded) /
              Number(snapshot.report.totals.totalInboundMuxed)) *
              100,
          ),
        )
      : 0;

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
    const val = (liveVaultNum * pct).toFixed(2);
    setShieldAmount(val);
  };

  return (
    <div className="vire-stagger space-y-8">
      {/* Quiet Editorial Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[60ch]">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#7A7974]">
            {snapshot.company.name} · Protocol 30
          </p>
          <h1 className="font-editorial mt-2 text-[34px] font-normal text-[#141413] sm:text-[42px]">
            Collect on unique addresses. Pay teams privately.
          </h1>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#7A7974]">
          <span>Single vault</span>
          <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
        </div>
      </div>

      {/* Unified Architectural Balance Ledger Strip (1 surface, 4 crisp hairline cells) */}
      <section className="vire-surface overflow-hidden">
        <div className="grid grid-cols-1 divide-y divide-[#141413]/[0.07] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <p className="text-xs font-medium text-[#7A7974]">Public vault balance</p>
            <p className="tabular-nums mt-2 font-mono text-[26px] font-medium tracking-[-0.03em] text-[#141413]">
              {formatUsdc(snapshot.report.vaultStats.liveBalance)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
              Ready to shield or hold as reserve
            </p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-[#7A7974]">Confidential payroll pool</p>
              <LockSimple size={13} weight="bold" className="text-[#0E6F4E]" />
            </div>
            <p className="tabular-nums mt-2 font-mono text-[26px] font-medium tracking-[-0.03em] text-[#141413]">
              {formatUsdc(snapshot.company.totalConfidential)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#0E6F4E]">
              Event-synced · hidden on-chain
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-[#7A7974]">CAP-84 invoiced volume</p>
            <p className="tabular-nums mt-2 font-mono text-[26px] font-medium tracking-[-0.03em] text-[#141413]">
              {formatUsdc(snapshot.report.totals.totalInboundMuxed)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
              {snapshot.report.inboundMuxedDeposits.length} settled across 1 contract
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-[#7A7974]">Shielded to date</p>
            <p className="tabular-nums mt-2 font-mono text-[26px] font-medium tracking-[-0.03em] text-[#141413]">
              {formatUsdc(snapshot.report.vaultStats.totalShielded)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
              {snapshot.report.vaultStats.batchCount.toString()} proofless lump-sum batch
              {snapshot.report.vaultStats.batchCount === 1n ? "" : "es"}
            </p>
          </div>
        </div>

        {/* Minimal capital allocation hairline bar */}
        <div className="flex items-center justify-between gap-4 border-t border-[#141413]/[0.06] bg-[#FBFBF9] px-5 py-2.5 text-[11.5px] text-[#7A7974]">
          <div className="flex items-center gap-3">
            <span>
              Active liquidity{" "}
              <strong className="tabular-nums font-mono font-medium text-[#141413]">
                {formatUsdc(totalCapital)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#D4D3CE]">
              ·
            </span>
            <span>{shieldedRatio}% of invoiced revenue shielded into confidential payroll</span>
          </div>
          <div className="hidden h-1.5 w-36 overflow-hidden rounded-full bg-[#E8E6E0] sm:block">
            <div
              className="h-full rounded-full bg-[#141413] transition-[width] duration-300 ease-out"
              style={{ width: `${shieldedRatio}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main 12-Col Asymmetric Workspace: Left 7 Ledger · Right 5 Unified Action Dock */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Calm Inbound Invoice Ledger */}
        <section className="vire-surface overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141413]/[0.07] px-5 py-4">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                Inbound invoice ledger
              </h2>
              <span className="font-mono text-xs text-[#7A7974]">{snapshot.invoices.length}</span>
            </div>
            <span className="text-[11.5px] text-[#7A7974]">
              Reconciled from SAC <code className="font-mono text-[#52514D]">to_muxed_id</code>
            </span>
          </div>

          <div className="divide-y divide-[#141413]/[0.06]">
            {snapshot.invoices.slice(0, 8).map((inv) => (
              <div
                key={inv.id.toString()}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-[#FAF9F6]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-medium text-[#141413]">
                      #{inv.id.toString()}
                    </span>
                    <span className="truncate text-[13px] text-[#2F2F2C]">{inv.memoLabel}</span>
                    <Tag
                      tone={
                        inv.status === "PAID"
                          ? "emerald"
                          : inv.status === "PARTIAL"
                            ? "amber"
                            : "neutral"
                      }
                      dot
                    >
                      {inv.status === "PAID"
                        ? "Settled"
                        : inv.status === "PARTIAL"
                          ? "Partial"
                          : "Open"}
                    </Tag>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#7A7974]">
                    <CopyChip
                      value={inv.muxedAddress}
                      display={`${inv.muxedAddress.slice(0, 10)}…${inv.muxedAddress.slice(-6)}`}
                    />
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

                <div className="text-right">
                  <p className="tabular-nums font-mono text-[13.5px] font-medium text-[#141413]">
                    {formatUsdc(
                      inv.effectivePaidAmount > 0n ? inv.effectivePaidAmount : inv.expectedAmount,
                    )}
                  </p>
                  {inv.txHashes[0] && (
                    <div className="mt-1">
                      <CopyChip value={inv.txHashes[0]} explorerKind="tx" />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right: Unified 3-Mode Treasury Action Dock (Emil clip-path segmented switcher) */}
        <aside className="vire-surface p-5 lg:sticky lg:top-20 lg:col-span-5">
          <SegmentedControl
            ariaLabel="Treasury action"
            options={DOCK_TABS}
            value={dock}
            onChange={setDock}
            className="w-full"
          />

          {/* Mode 1: Private Confidential Payroll */}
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

          {/* Mode 2: Proofless Lump-Sum Shield */}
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

          {/* Mode 3: Issue CAP-84 W-Address Invoice */}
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
    </div>
  );
}
