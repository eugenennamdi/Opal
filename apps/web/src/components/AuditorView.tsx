import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CaretDown,
  CaretRight,
  DownloadSimple,
  Eye,
  EyeSlash,
  Key,
  ShieldCheck,
  Warning,
} from "@phosphor-icons/react";
import { STELLAR_TESTNET, formatUsdc, formatUsdcExact } from "@opal/sdk";
import type { WorkspaceSnapshot } from "../lib/opal-runtime";
import {
  Button,
  CopyChip,
  Input,
  InspectorSheet,
  SegmentedControl,
  Tag,
  XRayAmount,
  truncateMid,
  type SegmentOption,
} from "./ui/primitives";
import { cn } from "../lib/utils";

type PayrollRow = WorkspaceSnapshot["report"]["payrollEntries"][number];
type VisibilityMode = "public" | "auditor";

const VISIBILITY_MODES: readonly SegmentOption<VisibilityMode>[] = [
  { id: "public", label: "Public ledger", icon: <EyeSlash size={13} weight="bold" /> },
  { id: "auditor", label: "Auditor view", icon: <Eye size={13} weight="bold" /> },
];

export function AuditorView({
  snapshot,
  inspectorMode,
  auditorKeyInput,
  onApplyAuditorKey,
  onClearAuditorKey,
  onExportCsv,
}: {
  snapshot: WorkspaceSnapshot;
  inspectorMode: boolean;
  auditorKeyInput: string;
  onApplyAuditorKey: (hex: string) => Promise<void>;
  onClearAuditorKey: () => Promise<void>;
  onExportCsv: () => void;
}) {
  const [draftKey, setDraftKey] = useState(auditorKeyInput);
  const [showManualKey, setShowManualKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [inspectedRow, setInspectedRow] = useState<PayrollRow | null>(null);

  useEffect(() => {
    setDraftKey(auditorKeyInput);
  }, [auditorKeyInput]);

  const unlocked = snapshot.report.totals.auditorUnlocked;
  const demoViewKey = snapshot.deployment.sandbox.auditor.viewKeyHex;
  const conservation = snapshot.report.conservation;
  const eventWindow = snapshot.report.eventWindow;

  const liveInspectedRow = inspectedRow
    ? snapshot.report.payrollEntries.find((r) => r.cursor === inspectedRow.cursor) ?? inspectedRow
    : null;

  const labelFor = (addr: string) =>
    snapshot.addressLabels[addr] ?? truncateMid(addr, 6, 5);

  const handleModeChange = async (mode: VisibilityMode) => {
    if (loading) return;
    setLoading(true);
    try {
      if (mode === "auditor") {
        const keyToUse = draftKey.trim() || demoViewKey;
        setDraftKey(keyToUse);
        await onApplyAuditorKey(keyToUse);
      } else {
        setDraftKey("");
        await onClearAuditorKey();
      }
    } catch {
      // Error surfaced via App toast notification
    } finally {
      setLoading(false);
    }
  };

  const handleApplyManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftKey.trim()) return;
    setLoading(true);
    try {
      await onApplyAuditorKey(draftKey);
    } catch {
      // Error surfaced via App toast notification
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="opal-stagger space-y-7">
      {/* Header + Opal X-Ray Optical Lens Switch */}
      <div className="flex flex-col gap-4 border-b border-[#0B0D11]/[0.07] pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#667085]">
            Opal X-Ray Ledger &amp; Auditor View
            {inspectorMode ? ` · Read-only auditor_id = ${snapshot.deployment.auditorId}` : ""}
          </p>
          <h1 className="font-display mt-1.5 text-[30px] text-[#0B0D11] sm:text-[36px]">
            Public ledger vs. <span className="text-[#0A6B63]">Opal Auditor View.</span>
          </h1>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Public ledger vs Opal Auditor View"
            options={VISIBILITY_MODES}
            value={unlocked ? "auditor" : "public"}
            onChange={(m) => void handleModeChange(m)}
            variant="ink"
          />
          <Button type="button" variant="secondary" size="md" onClick={onExportCsv}>
            <DownloadSimple size={14} weight="bold" />
            Download CSV
          </Button>
        </div>
      </div>

      {/* Functional Optical Lens Status Bar + Collapsible Manual Key Input */}
      <section
        className={cn(
          "overflow-hidden rounded-[13px] transition-all duration-200",
          unlocked ? "opal-glass-lens" : "opal-surface",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Tag tone={unlocked ? "emerald" : "crimson"} dot>
              {unlocked ? "Opal Auditor View · Read-only" : "Opaque on public ledger"}
            </Tag>
            <span className="text-xs text-[#475467]">
              {unlocked
                ? "Your auditor can verify every dollar paid with zero ability to move or spend company funds."
                : "Competitors and coworkers see that a payout happened, while every salary amount stays opaque."}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowManualKey((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#475467] transition-colors duration-150 hover:text-[#0B0D11]"
          >
            <Key size={13} weight="bold" />
            <span>{showManualKey ? "Hide view key" : "Use custom view key"}</span>
            <CaretDown
              size={12}
              weight="bold"
              className={cn(
                "transition-transform duration-150 ease-out",
                showManualKey && "rotate-180",
              )}
            />
          </button>
        </div>

        {showManualKey && (
          <form
            onSubmit={handleApplyManual}
            className="opal-enter flex flex-wrap items-center gap-2 border-t border-[#0B0D11]/[0.07] bg-white/90 px-5 py-3.5"
          >
            <Input
              type="text"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="Paste 64-character read-only Opal Auditor View Key…"
              className="flex-1 font-mono text-xs"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDraftKey(demoViewKey)}
            >
              Fill demo key
            </Button>
            <Button type="submit" size="sm" disabled={loading || !draftKey.trim()}>
              {loading ? "Decrypting…" : "Unlock"}
            </Button>
          </form>
        )}
      </section>

      {eventWindow?.clamped && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-[11px] border border-[#B45309]/20 bg-[#FFFBEB] px-4 py-3 text-xs text-[#B45309]"
        >
          <Warning size={16} weight="bold" className="shrink-0" />
          <span>
            <strong>Soroban RPC retention window active.</strong> Testnet RPC retains ~7 days of
            historical events (oldest available ledger #{eventWindow.oldestLedger}). Older deposits
            prior to that cutoff are excluded from this event scan, while live vault balances
            remain exact.
          </span>
        </div>
      )}

      {/* Unified 4-Column Business Reconciliation Strip */}
      <section className="opal-surface overflow-hidden">
        <div className="grid grid-cols-1 divide-y divide-[#0B0D11]/[0.07] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <p className="text-xs font-medium text-[#667085]">Collected from clients</p>
            <p className="tabular-nums mt-2 font-mono text-[24px] font-medium tracking-[-0.03em] text-[#0B0D11]">
              {formatUsdc(snapshot.report.totals.totalInboundMuxed)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#667085]">
              {snapshot.report.inboundMuxedDeposits.length} settled deposits
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-[#667085]">Moved to payroll</p>
            <p className="tabular-nums mt-2 font-mono text-[24px] font-medium tracking-[-0.03em] text-[#0B0D11]">
              {formatUsdc(snapshot.report.totals.totalShielded)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#667085]">
              {snapshot.report.shieldBatches.length} funding batch
              {snapshot.report.shieldBatches.length === 1 ? "" : "es"}
            </p>
          </div>

          <div className={cn("p-5 transition-colors duration-200", unlocked && "bg-[#EDF7F6]/65")}>
            <p className="text-xs font-medium text-[#667085]">Paid to team</p>
            <div className="mt-2 flex items-center justify-start">
              <XRayAmount
                unlocked={unlocked}
                large
                align="left"
                value={formatUsdc(
                  conservation?.companyPayrollDisbursed ??
                    snapshot.report.totals.totalDecryptedPayrollOut,
                )}
              />
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#667085]">
              {unlocked ? (
                <span className="inline-flex items-center gap-1 font-medium text-[#0A6B63]">
                  <ShieldCheck size={12} weight="bold" />
                  {inspectorMode ? "Dual-channel verified" : "Books reconciled"}
                </span>
              ) : (
                "Hidden on public blockchain"
              )}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-[#667085]">Operating balance</p>
            <p className="tabular-nums mt-2 font-mono text-[24px] font-medium tracking-[-0.03em] text-[#0B0D11]">
              {formatUsdc(snapshot.report.totals.unshieldedVaultBalance)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#667085]">
              {inspectorMode ? "Live SAC balance on C_vault" : "Remaining business balance"}
            </p>
          </div>
        </div>

        {/* Live Accounting Conservation Proof Strip */}
        {conservation && (
          <div className="grid grid-cols-1 divide-y divide-[#0B0D11]/[0.06] border-t border-[#0B0D11]/[0.07] bg-[#F7F9FB] text-xs lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <div className="min-w-0">
                <span className="font-medium text-[#0B0D11]">Public vault conservation</span>
                <p className="tabular-nums mt-0.5 font-mono text-[11px] text-[#667085]">
                  {formatUsdc(snapshot.report.totals.totalInboundMuxed)} ={" "}
                  {formatUsdc(snapshot.report.vaultStats.liveBalance)} +{" "}
                  {formatUsdc(snapshot.report.vaultStats.totalShielded)}
                  {snapshot.report.vaultStats.totalPublicWithdrawn > 0n
                    ? ` + ${formatUsdc(snapshot.report.vaultStats.totalPublicWithdrawn)}`
                    : ""}
                </p>
              </div>
              {conservation.publicVaultBalanced ? (
                <Tag tone="emerald" dot>
                  $0.00 variance · Balanced
                </Tag>
              ) : eventWindow?.clamped ? (
                <Tag tone="amber" dot>
                  History truncated
                </Tag>
              ) : (
                <Tag tone="amber" dot>
                  {formatUsdcExact(conservation.publicVaultVariance)} variance
                </Tag>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <div className="min-w-0">
                <span className="font-medium text-[#0B0D11]">Confidential payroll conservation</span>
                <p className="tabular-nums mt-0.5 font-mono text-[11px] text-[#667085]">
                  {unlocked ? (
                    <>
                      {formatUsdc(snapshot.report.vaultStats.totalShielded)} ={" "}
                      {formatUsdc(conservation.companyPayrollDisbursed)} +{" "}
                      {formatUsdc(conservation.auditorUnspentPayrollPool)}
                      {conservation.companyWithdrawals > 0n
                        ? ` + ${formatUsdc(conservation.companyWithdrawals)}`
                        : ""}
                    </>
                  ) : (
                    <>
                      {formatUsdc(snapshot.report.vaultStats.totalShielded)} = Encrypted payouts +
                      Encrypted pool
                    </>
                  )}
                </p>
              </div>
              {unlocked ? (
                conservation.payrollPoolBalanced ? (
                  <Tag tone="emerald" dot>
                    $0.00 variance · Verified
                  </Tag>
                ) : eventWindow?.clamped ? (
                  <Tag tone="amber" dot>
                    History truncated
                  </Tag>
                ) : (
                  <Tag tone="amber" dot>
                    {formatUsdcExact(conservation.payrollPoolVariance)} variance
                  </Tag>
                )
              ) : (
                <Tag tone="neutral">Unlock to verify</Tag>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Payroll Ledger Table */}
      <section className="opal-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0B0D11]/[0.07] px-6 py-4">
          <div>
            <div className="flex items-baseline gap-2">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#0B0D11]">
                Opal X-Ray Ledger · Team payroll
              </h2>
              <span className="font-mono text-xs text-[#667085]">
                {snapshot.report.payrollEntries.length}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#667085]">
              {unlocked
                ? "Showing exact decrypted salaries reconciled from Stellar. Click any row to inspect the cryptographic proof."
                : "Public ledger view: unlock with the Opal Auditor View Key to reveal exact salaries without spend access."}
            </p>
          </div>
          {!unlocked && (
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={loading}
              onClick={() => void handleModeChange("auditor")}
            >
              <Eye size={14} weight="bold" />
              {loading ? "Unlocking…" : "Unlock Auditor View"}
            </Button>
          )}
        </div>

        {/* Mobile Card View (< sm): zero horizontal table clipping at 390px */}
        <div className="divide-y divide-[#0B0D11]/[0.06] sm:hidden">
          {snapshot.report.payrollEntries.map((row) => (
            <div
              key={row.cursor}
              onClick={() => setInspectedRow(row)}
              className="cursor-pointer space-y-2.5 px-4 py-4 transition-colors duration-150 hover:bg-[#F7F9FB]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#0B0D11]">
                    {labelFor(row.from)} <span className="text-[#98A2B3]">→</span>{" "}
                    {labelFor(row.to)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#667085]">
                    {row.type === "transfer" ? "Private payroll payout" : "Wallet cash-out"} · Ledger
                    #{row.ledger}
                  </p>
                </div>
                <div className="shrink-0">
                  {row.type === "withdraw" && !unlocked ? (
                    <span className="tabular-nums font-mono text-[13px] font-medium text-[#0B0D11]">
                      {row.publicView.publicAmount !== undefined
                        ? formatUsdc(row.publicView.publicAmount)
                        : "Public"}
                    </span>
                  ) : (
                    <XRayAmount
                      unlocked={unlocked && Boolean(row.auditorView)}
                      value={row.auditorView ? formatUsdc(row.auditorView.amount) : undefined}
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {unlocked && row.auditorView ? (
                  <Tag tone="emerald" dot>
                    Verified match · Read-only
                  </Tag>
                ) : (
                  <span className="font-mono text-[10.5px] text-[#667085]">
                    {row.type === "withdraw" ? "b_tilde " : "v_tilde "}
                    {row.publicView.encryptedAmountHex.slice(0, 14)}…
                  </span>
                )}
                <div className="flex items-center gap-1.5">
                  <CopyChip value={row.txHash} explorerKind="tx" />
                  <CaretRight size={13} weight="bold" className="text-[#98A2B3]" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#0B0D11]/[0.07] bg-[#F7F9FB] font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#667085]">
                <th className="px-6 py-3 font-medium">Receipt</th>
                <th className="px-4 py-3 font-medium">From → Recipient</th>
                <th className="px-4 py-3 font-medium">
                  {inspectorMode ? "On-chain ciphertext" : "Privacy status"}
                </th>
                <th className="px-6 py-3 text-right font-medium">
                  {unlocked ? "Auditor view" : "Public view"}
                </th>
                <th className="w-8 pr-4" aria-label="Inspect" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0B0D11]/[0.06]">
              {snapshot.report.payrollEntries.map((row) => (
                <tr
                  key={row.cursor}
                  onClick={() => setInspectedRow(row)}
                  className="group cursor-pointer transition-colors duration-150 hover:bg-[#F7F9FB]"
                >
                  <td className="whitespace-nowrap px-6 py-3.5">
                    <div className="font-mono font-medium text-[#0B0D11]">#{row.ledger}</div>
                    <div className="mt-1">
                      <CopyChip value={row.txHash} explorerKind="tx" />
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="text-[13px] font-medium text-[#0B0D11]">
                      {labelFor(row.from)} <span className="text-[#98A2B3]">→</span>{" "}
                      {labelFor(row.to)}
                    </div>
                    <div className="mt-1 text-[11px] text-[#667085]">
                      {row.type === "transfer" ? "Private payroll payout" : "Wallet cash-out"}
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    {inspectorMode ? (
                      <div className="font-mono text-[11px] leading-relaxed text-[#667085]">
                        <div>
                          <span className="text-[#98A2B3]">r_e </span>
                          {row.publicView.ephemeralKeyHex.slice(0, 18)}…
                        </div>
                        <div>
                          <span className="text-[#98A2B3]">v_tilde </span>
                          {row.publicView.encryptedAmountHex.slice(0, 18)}…
                        </div>
                        <div>
                          <span className="text-[#98A2B3]">v_aud_s </span>
                          {row.publicView.auditorCipherHex.slice(0, 18)}…
                        </div>
                      </div>
                    ) : unlocked && row.auditorView ? (
                      <Tag tone="emerald" dot>
                        Verified match · Read-only
                      </Tag>
                    ) : (
                      <div className="space-y-0.5">
                        <span className="block text-xs text-[#475467]">
                          {row.type === "withdraw"
                            ? "Public cash-out · Remaining encrypted"
                            : "Amount encrypted on Stellar"}
                        </span>
                        <span className="block font-mono text-[10.5px] text-[#667085]">
                          {row.type === "withdraw" ? "b_tilde " : "v_tilde "}
                          {row.publicView.encryptedAmountHex.slice(0, 14)}…
                        </span>
                      </div>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-6 py-3.5 text-right">
                    {row.type === "withdraw" && !unlocked ? (
                      <div className="inline-flex flex-col items-end text-right">
                        <p className="tabular-nums font-mono text-[13.5px] font-medium text-[#0B0D11]">
                          {row.publicView.publicAmount !== undefined
                            ? formatUsdc(row.publicView.publicAmount)
                            : "Public"}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-[#B45309]">
                          Public cash-out · Remaining hidden
                        </p>
                      </div>
                    ) : (
                      <XRayAmount
                        unlocked={unlocked && Boolean(row.auditorView)}
                        value={row.auditorView ? formatUsdc(row.auditorView.amount) : undefined}
                        subtext={
                          row.auditorView
                            ? `Remaining pool ${formatUsdc(row.auditorView.senderPostBalance)}`
                            : undefined
                        }
                      />
                    )}
                  </td>

                  <td className="pr-4 text-right">
                    <CaretRight
                      size={13}
                      weight="bold"
                      className="inline text-[#CBD5E1] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0B0D11]"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* On-Chain Allowlist Policy & Compliance Anchor */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0B0D11]/[0.06] bg-[#F7F9FB] px-6 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#475467]">
            <ShieldCheck size={14} weight="bold" className="shrink-0 text-[#0A6B63]" />
            <span className="font-medium text-[#0B0D11]">On-chain Allowlist Policy active</span>
            <span className="text-[#667085]">
              {inspectorMode
                ? "OpenZeppelin AllowlistPolicyContract gates confidential registration and transfers."
                : "Only approved business and team accounts can hold or receive private payroll."}
            </span>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <CopyChip
              value={snapshot.deployment.contracts.allowlist}
              display={`Allowlist ${snapshot.deployment.contracts.allowlist.slice(0, 5)}…${snapshot.deployment.contracts.allowlist.slice(-4)}`}
              explorerKind="contract"
            />
            <CopyChip
              value={snapshot.deployment.contracts.auditor}
              display={`Auditor #${snapshot.deployment.auditorId}`}
              explorerKind="contract"
            />
          </div>
        </div>
      </section>

      {/* Supporting Accounting Anchors */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="opal-surface overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-[#0B0D11]/[0.07] px-5 py-3.5">
            <h3 className="text-[13px] font-semibold text-[#0B0D11]">Client invoice deposits</h3>
            <span className="font-mono text-xs text-[#667085]">
              {snapshot.report.inboundMuxedDeposits.length}
            </span>
          </div>
          <div className="divide-y divide-[#0B0D11]/[0.06]">
            {snapshot.report.inboundMuxedDeposits.map((d, idx) => (
              <div
                key={`${d.txHash}-${idx}`}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-medium text-[#0B0D11]">
                    Invoice #{d.invoiceId.toString()}
                  </span>
                  <span className="ml-2 text-[#667085]">{labelFor(d.from)}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="tabular-nums font-mono font-medium text-[#0B0D11]">
                    {formatUsdc(d.amount)}
                  </span>
                  <CopyChip value={d.txHash} explorerKind="tx" />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="opal-surface overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-[#0B0D11]/[0.07] px-5 py-3.5">
            <h3 className="text-[13px] font-semibold text-[#0B0D11]">Payroll funding batches</h3>
            <span className="font-mono text-xs text-[#667085]">
              {snapshot.report.shieldBatches.length}
            </span>
          </div>
          <div className="divide-y divide-[#0B0D11]/[0.06]">
            {snapshot.report.shieldBatches.map((s) => (
              <div
                key={s.txHash}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div className="min-w-0 truncate">
                  <span className="font-mono font-medium text-[#0B0D11]">
                    Batch #{s.batchId.toString()}
                  </span>
                  <span className="ml-2 text-[#667085]">
                    {s.invoiceIds.map((id) => `#${id}`).join(", ")}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="tabular-nums font-mono font-medium text-[#0B0D11]">
                    {formatUsdc(s.amount)}
                  </span>
                  <CopyChip value={s.txHash} explorerKind="tx" />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Payment Cryptographic Audit Drawer */}
      <InspectorSheet
        open={Boolean(liveInspectedRow)}
        onOpenChange={(open) => !open && setInspectedRow(null)}
        eyebrow="Payment audit proof"
        title={liveInspectedRow ? `Stellar Ledger #${liveInspectedRow.ledger}` : ""}
        subtitle={
          liveInspectedRow
            ? `${labelFor(liveInspectedRow.from)} → ${labelFor(liveInspectedRow.to)}`
            : undefined
        }
      >
        {liveInspectedRow && (
          <div className="space-y-6">
            <div
              className={cn(
                "flex items-center justify-between rounded-[11px] p-4 shadow-[inset_0_0_0_1px_rgba(11,13,17,0.06)]",
                unlocked && liveInspectedRow.auditorView ? "bg-[#EDF7F6]/75" : "bg-[#F7F9FB]",
              )}
            >
              <div>
                <p className="text-xs font-medium text-[#667085]">
                  {liveInspectedRow.type === "withdraw" && !unlocked
                    ? "Public cash-out amount (remaining balance hidden)"
                    : unlocked
                      ? "Decrypted salary amount"
                      : "Public blockchain visibility"}
                </p>
                <div className="mt-1.5">
                  {liveInspectedRow.type === "withdraw" &&
                  !unlocked &&
                  liveInspectedRow.publicView.publicAmount !== undefined ? (
                    <p className="tabular-nums font-mono text-[26px] font-medium leading-tight text-[#0B0D11]">
                      {formatUsdc(liveInspectedRow.publicView.publicAmount)}
                    </p>
                  ) : (
                    <XRayAmount
                      unlocked={unlocked && Boolean(liveInspectedRow.auditorView)}
                      large
                      align="left"
                      value={
                        liveInspectedRow.auditorView
                          ? formatUsdc(liveInspectedRow.auditorView.amount)
                          : undefined
                      }
                      subtext={
                        liveInspectedRow.auditorView
                          ? `Remaining pool: ${formatUsdc(liveInspectedRow.auditorView.senderPostBalance)}`
                          : undefined
                      }
                    />
                  )}
                </div>
              </div>

              {!unlocked && (
                <Button
                  type="button"
                  size="sm"
                  disabled={loading}
                  onClick={() => void handleModeChange("auditor")}
                >
                  <Eye size={13} weight="bold" />
                  Unlock
                </Button>
              )}
            </div>

            <div className="space-y-2.5 text-xs">
              <p className="font-medium text-[#0B0D11]">Accounts</p>
              <div className="divide-y divide-[#0B0D11]/[0.06] rounded-[11px] border border-[#0B0D11]/[0.07]">
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#667085]">From</span>
                  <CopyChip value={liveInspectedRow.from} explorerKind="account" />
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#667085]">To</span>
                  <CopyChip value={liveInspectedRow.to} explorerKind="account" />
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#667085]">Integrity check</span>
                  {unlocked && liveInspectedRow.auditorView ? (
                    <Tag tone="emerald" dot>
                      Dual-channel verified
                    </Tag>
                  ) : (
                    <Tag tone="neutral">Requires view key</Tag>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <p className="font-medium text-[#0B0D11]">On-chain encrypted payload (Grumpkin)</p>
              <div className="space-y-3 rounded-[11px] border border-[#0B0D11]/[0.07] bg-[#F7F9FB] p-4 font-mono text-[11px] break-all text-[#344054]">
                <div>
                  <span className="block text-[10px] uppercase text-[#667085]">
                    r_e (Ephemeral public key)
                  </span>
                  {liveInspectedRow.publicView.ephemeralKeyHex}
                </div>
                <div className="border-t border-[#0B0D11]/[0.06] pt-2.5">
                  <span className="block text-[10px] uppercase text-[#667085]">
                    v_tilde (Encrypted payout amount)
                  </span>
                  {liveInspectedRow.publicView.encryptedAmountHex}
                </div>
                <div className="border-t border-[#0B0D11]/[0.06] pt-2.5">
                  <span className="block text-[10px] uppercase text-[#667085]">
                    v_aud_s (Auditor view channel)
                  </span>
                  {liveInspectedRow.publicView.auditorCipherHex}
                </div>
              </div>
            </div>

            <a
              href={`${STELLAR_TESTNET.explorerBaseUrl}/tx/${liveInspectedRow.txHash}`}
              target="_blank"
              rel="noreferrer"
              title="Open live transaction on Stellar Testnet explorer"
              className="opal-press flex items-center justify-between gap-3 rounded-[9px] bg-[#0B0D11] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#1A1E26]"
            >
              <span className="min-w-0 truncate font-mono">
                {liveInspectedRow.txHash.slice(0, 12)}…{liveInspectedRow.txHash.slice(-10)}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                Verify on Stellar
                <ArrowUpRight size={13} weight="bold" />
              </span>
            </a>
          </div>
        )}
      </InspectorSheet>
    </div>
  );
}
