import React, { useState } from "react";
import {
  ArrowRight,
  LockKey,
  PaperPlaneTilt,
  Plus,
  Receipt,
  ShieldCheck,
  Vault,
} from "@phosphor-icons/react";
import { formatUsdc } from "@vire/sdk";
import type { WorkspaceSnapshot } from "../lib/vire-runtime";
import { Badge, CopyChip } from "./UiPrimitives";

export function CompanyView({
  snapshot,
  busy,
  onCreateInvoice,
  onShield,
  onPayEmployee,
}: {
  snapshot: WorkspaceSnapshot;
  busy: boolean;
  onCreateInvoice: (p: { invoiceId: number; amountUsdc: string; dueDays: number; memo: string }) => Promise<void>;
  onShield: (p: { amountUsdc: string; invoiceIds: bigint[] }) => Promise<void>;
  onPayEmployee: (p: { employeeIndex: number; amountUsdc: string }) => Promise<void>;
}) {
  const nextIdSuggestion =
    snapshot.invoices.reduce((max, inv) => {
      const n = Number(inv.id);
      return n > max && n < 2000 ? n : max;
    }, 1003) + 1;

  const [invId, setInvId] = useState(String(nextIdSuggestion));
  const [invAmount, setInvAmount] = useState("4200");
  const [invMemo, setInvMemo] = useState("Q1 Infrastructure & Telemetry Retainer");
  const [invDueDays, setInvDueDays] = useState("14");

  const defaultShieldUsdc =
    snapshot.report.vaultStats.liveBalance > 0n
      ? (Number(snapshot.report.vaultStats.liveBalance) / 1e7).toFixed(2)
      : "3000";
  const [shieldAmount, setShieldAmount] = useState(defaultShieldUsdc);

  const [empIdx, setEmpIdx] = useState(0);
  const [payAmount, setPayAmount] = useState("1250");

  const paidInvoiceIds = snapshot.invoices
    .filter((i) => i.effectivePaidAmount > 0n)
    .slice(0, 6)
    .map((i) => i.id);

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

  return (
    <div className="animate-enter space-y-8">
      {/* Editorial Section Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EAEAEA] pb-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
            Company Treasury Workspace · {snapshot.company.name}
          </p>
          <h1 className="font-editorial mt-1.5 text-3xl font-medium text-[#111111] sm:text-4xl">
            Collect on unique addresses. Pay teams privately.
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#5B5B57]">
          <span>Single Vault Contract:</span>
          <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
        </div>
      </div>

      {/* 4-Card Bento KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="vire-card p-5">
          <div className="flex items-center justify-between text-[#787774]">
            <span className="text-xs font-medium">Public Vault Balance</span>
            <Vault size={16} weight="bold" />
          </div>
          <p className="tabular-nums mt-3 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(snapshot.report.vaultStats.liveBalance)}
          </p>
          <p className="mt-1.5 text-xs text-[#787774]">
            Unshielded vUSDC ready for payroll pool or tax reserve
          </p>
        </div>

        <div className="vire-card p-5">
          <div className="flex items-center justify-between text-[#787774]">
            <span className="text-xs font-medium">Confidential Payroll Pool</span>
            <LockKey size={16} weight="bold" />
          </div>
          <p className="tabular-nums mt-3 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(snapshot.company.totalConfidential)}
          </p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Badge tone="green">Synced from Events</Badge>
          </div>
        </div>

        <div className="vire-card p-5">
          <div className="flex items-center justify-between text-[#787774]">
            <span className="text-xs font-medium">CAP-84 Invoiced Volume</span>
            <Receipt size={16} weight="bold" />
          </div>
          <p className="tabular-nums mt-3 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(snapshot.report.totals.totalInboundMuxed)}
          </p>
          <p className="mt-1.5 text-xs text-[#787774]">
            {snapshot.report.inboundMuxedDeposits.length} settled across 1 contract
          </p>
        </div>

        <div className="vire-card p-5">
          <div className="flex items-center justify-between text-[#787774]">
            <span className="text-xs font-medium">Total Shielded</span>
            <ShieldCheck size={16} weight="bold" />
          </div>
          <p className="tabular-nums mt-3 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(snapshot.report.vaultStats.totalShielded)}
          </p>
          <p className="mt-1.5 text-xs text-[#787774]">
            {snapshot.report.vaultStats.batchCount.toString()} proofless lump-sum batch(es)
          </p>
        </div>
      </div>

      {/* Main 2-Column Treasury Loop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Issue CAP-84 W-Address Invoice + Invoice Ledger */}
        <div className="space-y-6 lg:col-span-7">
          <form onSubmit={handleCreate} className="vire-card p-6">
            <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[#111111]">
                  1. Issue CAP-84 Muxed Invoice
                </h2>
                <p className="mt-0.5 text-xs text-[#787774]">
                  Derives a unique Protocol 30 <code className="font-mono">W…</code> deposit address
                  on your single vault with zero per-invoice contract deploys.
                </p>
              </div>
              <Badge tone="blue">CAP-84 W-Address</Badge>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs font-medium text-[#4A4A47]">
                Invoice # (u64 ID)
                <input
                  type="number"
                  min={1}
                  required
                  value={invId}
                  onChange={(e) => setInvId(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                />
              </label>
              <label className="text-xs font-medium text-[#4A4A47]">
                Amount (vUSDC)
                <input
                  type="text"
                  required
                  value={invAmount}
                  onChange={(e) => setInvAmount(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                />
              </label>
              <label className="text-xs font-medium text-[#4A4A47]">
                Due Window (Days)
                <input
                  type="number"
                  min={0}
                  value={invDueDays}
                  onChange={(e) => setInvDueDays(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                />
              </label>
            </div>

            <label className="mt-3 block text-xs font-medium text-[#4A4A47]">
              Line Item Description (SHA-256 hash anchored on-chain)
              <input
                type="text"
                value={invMemo}
                onChange={(e) => setInvMemo(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
              />
            </label>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="vire-btn-primary inline-flex items-center gap-1.5 px-4 py-2"
              >
                <Plus size={14} weight="bold" />
                Issue W-Address Invoice
              </button>
            </div>
          </form>

          {/* Invoice Ledger */}
          <div className="vire-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#EAEAEA] px-6 py-4">
              <h3 className="text-sm font-semibold text-[#111111]">
                Inbound Invoice Ledger ({snapshot.invoices.length})
              </h3>
              <span className="text-xs text-[#787774]">
                Reconciled from SAC <code className="font-mono">to_muxed_id</code> + Vault state
              </span>
            </div>
            <div className="divide-y divide-[#EAEAEA]">
              {snapshot.invoices.slice(0, 8).map((inv) => (
                <div
                  key={inv.id.toString()}
                  className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-sm hover:bg-[#FBFBFA]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#111111]">
                        #{inv.id.toString()}
                      </span>
                      <span className="truncate text-xs font-medium text-[#2F3437]">
                        {inv.memoLabel}
                      </span>
                      <Badge
                        tone={
                          inv.status === "PAID"
                            ? "green"
                            : inv.status === "PARTIAL"
                              ? "yellow"
                              : "neutral"
                        }
                      >
                        {inv.status}
                      </Badge>
                      {inv.rail === "RAW_SAC_W" && <Badge tone="blue">Raw W-SAC</Badge>}
                      {inv.rail === "HOSTED_VAULT" && <Badge tone="neutral">Hosted Vault</Badge>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-[#787774]">Deposit address:</span>
                      <CopyChip
                        value={inv.muxedAddress}
                        display={`${inv.muxedAddress.slice(0, 10)}…${inv.muxedAddress.slice(-8)}`}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="tabular-nums font-mono text-sm font-semibold text-[#111111]">
                      {formatUsdc(inv.effectivePaidAmount > 0n ? inv.effectivePaidAmount : inv.expectedAmount)}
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
          </div>
        </div>

        {/* Right 5 Cols: Step 2 Lump-Sum Shield + Step 3 Private Payroll Runner */}
        <div className="space-y-6 lg:col-span-5">
          {/* Step 2: Lump-Sum Proofless Shield */}
          <form onSubmit={handleShield} className="vire-card p-6">
            <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[#111111]">
                  2. Pool & Shield Payroll Budget
                </h2>
                <p className="mt-0.5 text-xs text-[#787774]">
                  Moves a single lump sum from the public vault into Confidential vUSDC
                  (proofless homomorphic deposit), breaking 1:1 invoice-to-salary correlation.
                </p>
              </div>
              <Badge tone="green">Proofless</Badge>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-[8px] border border-[#EAEAEA] bg-[#F7F6F3] px-3.5 py-2.5 text-xs">
              <span className="text-[#5B5B57]">Available in Public Vault</span>
              <span className="tabular-nums font-mono font-semibold text-[#111111]">
                {formatUsdc(snapshot.report.vaultStats.liveBalance)}
              </span>
            </div>

            <label className="mt-3 block text-xs font-medium text-[#4A4A47]">
              Lump-Sum Amount to Shield (vUSDC)
              <input
                type="text"
                required
                value={shieldAmount}
                onChange={(e) => setShieldAmount(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={busy || snapshot.report.vaultStats.liveBalance <= 0n}
              className="vire-btn-secondary mt-4 inline-flex w-full items-center justify-center gap-1.5 px-4 py-2.5"
            >
              <ArrowRight size={14} weight="bold" />
              Shield Pooled Budget to Payroll
            </button>
          </form>

          {/* Step 3: Confidential Payroll Runner */}
          <form onSubmit={handlePayroll} className="vire-card p-6">
            <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[#111111]">
                  3. Execute Confidential Payout
                </h2>
                <p className="mt-0.5 text-xs text-[#787774]">
                  Generates a real UltraHonk zero-knowledge proof in your browser (~2.7–3.9s).
                  Amount is hidden on-chain and encrypted for the Auditor View Key.
                </p>
              </div>
              <Badge tone="red">UltraHonk ZK</Badge>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block text-xs font-medium text-[#4A4A47]">
                Allowlisted Team Member / Vendor
                <select
                  value={empIdx}
                  onChange={(e) => setEmpIdx(Number(e.target.value))}
                  className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                >
                  {snapshot.employees.map((emp, i) => (
                    <option key={emp.publicKey} value={i}>
                      {emp.name} — {emp.role}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-[#4A4A47]">
                Private Payout Amount (vUSDC)
                <input
                  type="text"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-between rounded-[8px] border border-[#EAEAEA] bg-[#F7F6F3] px-3.5 py-2.5 text-xs">
                <span className="text-[#5B5B57]">Available Shielded Pool</span>
                <span className="tabular-nums font-mono font-semibold text-[#111111]">
                  {formatUsdc(snapshot.company.totalConfidential)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || snapshot.company.totalConfidential <= 0n}
              className="vire-btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 px-4 py-2.5"
            >
              <PaperPlaneTilt size={14} weight="bold" />
              Prove & Pay Privately (UltraHonk)
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
