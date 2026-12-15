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
} from "@phosphor-icons/react";
import { STELLAR_TESTNET, formatUsdc } from "@vire/sdk";
import type { WorkspaceSnapshot } from "../lib/vire-runtime";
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
  { id: "public", label: "Public chain", icon: <EyeSlash size={13} weight="bold" /> },
  { id: "auditor", label: "Accountant view", icon: <Eye size={13} weight="bold" /> },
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
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vire-stagger space-y-7">
      {/* Header + Plain-English Public vs. Accountant Switch */}
      <div className="flex flex-col gap-4 border-b border-[#141413]/[0.07] pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#7A7974]">
            Accountant &amp; Audit Access
            {inspectorMode ? ` · Read-only auditor_id = ${snapshot.deployment.auditorId}` : ""}
          </p>
          <h1 className="font-editorial mt-1.5 text-[32px] font-normal text-[#141413] sm:text-[36px]">
            Public ledger vs. accountant view.
          </h1>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Public vs Accountant ledger view"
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

      {/* Clear Human Status Strip + Collapsible Manual Key Input */}
      <section className="vire-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Tag tone={unlocked ? "emerald" : "crimson"} dot>
              {unlocked ? "Accountant access · View-only" : "Public blockchain view"}
            </Tag>
            <span className="text-xs text-[#52514D]">
              {unlocked
                ? "Your accountant can verify every dollar paid with zero ability to move or spend company funds."
                : "Competitors and coworkers see that a payout happened, but every salary amount stays hidden."}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowManualKey((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#52514D] transition-colors duration-150 hover:text-[#141413]"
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
            className="vire-enter flex flex-wrap items-center gap-2 border-t border-[#141413]/[0.07] bg-[#FBFBF9] px-5 py-3.5"
          >
            <Input
              type="text"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="Paste 64-character read-only Accountant View Key…"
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

      {/* Unified 4-Column Business Reconciliation Strip */}
      <section className="vire-surface overflow-hidden">
        <div className="grid grid-cols-1 divide-y divide-[#141413]/[0.07] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <p className="text-xs font-medium text-[#7A7974]">Collected from clients</p>
            <p className="tabular-nums mt-2 font-mono text-[24px] font-medium tracking-[-0.03em] text-[#141413]">
              {formatUsdc(snapshot.report.totals.totalInboundMuxed)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
              {snapshot.report.inboundMuxedDeposits.length} settled deposits
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-[#7A7974]">Moved to payroll</p>
            <p className="tabular-nums mt-2 font-mono text-[24px] font-medium tracking-[-0.03em] text-[#141413]">
              {formatUsdc(snapshot.report.totals.totalShielded)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
              {snapshot.report.shieldBatches.length} funding batch
              {snapshot.report.shieldBatches.length === 1 ? "" : "es"}
            </p>
          </div>

          <div className={cn("p-5 transition-colors duration-200", unlocked && "bg-[#EAF5F0]/50")}>
            <p className="text-xs font-medium text-[#7A7974]">Paid to team</p>
            <div className="mt-2 flex items-center justify-start">
              <XRayAmount
                unlocked={unlocked}
                large
                align="left"
                value={formatUsdc(snapshot.report.totals.totalDecryptedPayrollOut)}
              />
            </div>
            <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
              {unlocked ? (
                <span className="inline-flex items-center gap-1 font-medium text-[#0E6F4E]">
                  <ShieldCheck size={12} weight="bold" />
                  {inspectorMode ? "Dual-channel verified" : "Books reconciled"}
                </span>
              ) : (
                "Hidden on public blockchain"
              )}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-[#7A7974]">Operating balance</p>
            <p className="tabular-nums mt-2 font-mono text-[24px] font-medium tracking-[-0.03em] text-[#141413]">
              {formatUsdc(snapshot.report.totals.unshieldedVaultBalance)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
              {inspectorMode ? "Live SAC balance on C_vault" : "Remaining business balance"}
            </p>
          </div>
        </div>
      </section>

      {/* Payroll Ledger Table (Plain English by default; full ciphertexts in Inspector Mode or drawer) */}
      <section className="vire-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141413]/[0.07] px-6 py-4">
          <div>
            <div className="flex items-baseline gap-2">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                Team payroll &amp; payout ledger
              </h2>
              <span className="font-mono text-xs text-[#7A7974]">
                {snapshot.report.payrollEntries.length}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#7A7974]">
              {unlocked
                ? "Showing exact decrypted salaries reconciled from Stellar. Click any row to inspect the cryptographic proof."
                : "Public blockchain view: click Unlock Accountant View to see exact salaries with a read-only view key."}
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
              {loading ? "Unlocking…" : "Unlock Accountant View"}
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#141413]/[0.07] bg-[#FBFBF9] font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
                <th className="px-6 py-3 font-medium">Receipt</th>
                <th className="px-4 py-3 font-medium">From → Recipient</th>
                <th className="px-4 py-3 font-medium">
                  {inspectorMode ? "On-chain ciphertext (Stellar Expert)" : "Privacy status"}
                </th>
                <th className="px-6 py-3 text-right font-medium">
                  {unlocked ? "Accountant view" : "Public view"}
                </th>
                <th className="w-8 pr-4" aria-label="Inspect" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141413]/[0.06]">
              {snapshot.report.payrollEntries.map((row) => (
                <tr
                  key={row.cursor}
                  onClick={() => setInspectedRow(row)}
                  className="group cursor-pointer transition-colors duration-150 hover:bg-[#FAF9F6]"
                >
                  <td className="whitespace-nowrap px-6 py-3.5">
                    <div className="font-mono font-medium text-[#141413]">#{row.ledger}</div>
                    <div className="mt-1">
                      <CopyChip value={row.txHash} explorerKind="tx" />
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="text-[13px] font-medium text-[#141413]">
                      {labelFor(row.from)} <span className="text-[#9A9993]">→</span>{" "}
                      {labelFor(row.to)}
                    </div>
                    <div className="mt-1 text-[11px] text-[#7A7974]">
                      {row.type === "transfer" ? "Private payroll payout" : "Wallet cash-out"}
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    {inspectorMode ? (
                      <div className="font-mono text-[11px] leading-relaxed text-[#7A7974]">
                        <div>
                          <span className="text-[#9A9993]">r_e </span>
                          {row.publicView.ephemeralKeyHex.slice(0, 18)}…
                        </div>
                        <div>
                          <span className="text-[#9A9993]">v_tilde </span>
                          {row.publicView.encryptedAmountHex.slice(0, 18)}…
                        </div>
                        <div>
                          <span className="text-[#9A9993]">v_aud_s </span>
                          {row.publicView.auditorCipherHex.slice(0, 18)}…
                        </div>
                      </div>
                    ) : unlocked && row.auditorView ? (
                      <Tag tone="emerald" dot>
                        Verified match · Read-only
                      </Tag>
                    ) : (
                      <span className="text-xs text-[#7A7974]">
                        Amount encrypted on Stellar
                      </span>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-6 py-3.5 text-right">
                    {row.type === "withdraw" && !unlocked ? (
                      <div className="inline-flex flex-col items-end text-right">
                        <p className="tabular-nums font-mono text-[13.5px] font-medium text-[#141413]">
                          {row.publicView.publicAmount !== undefined
                            ? formatUsdc(row.publicView.publicAmount)
                            : "Public"}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-[#9A5B13]">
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
                      className="inline text-[#C4C3BD] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#141413]"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Supporting Accounting Anchors */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="vire-surface overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-[#141413]/[0.07] px-5 py-3.5">
            <h3 className="text-[13px] font-semibold text-[#141413]">Client invoice deposits</h3>
            <span className="font-mono text-xs text-[#7A7974]">
              {snapshot.report.inboundMuxedDeposits.length}
            </span>
          </div>
          <div className="divide-y divide-[#141413]/[0.06]">
            {snapshot.report.inboundMuxedDeposits.slice(0, 8).map((d, idx) => (
              <div
                key={`${d.txHash}-${idx}`}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-medium text-[#141413]">
                    Invoice #{d.invoiceId.toString()}
                  </span>
                  <span className="ml-2 text-[#7A7974]">{labelFor(d.from)}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="tabular-nums font-mono font-medium text-[#141413]">
                    {formatUsdc(d.amount)}
                  </span>
                  <CopyChip value={d.txHash} explorerKind="tx" />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="vire-surface overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-[#141413]/[0.07] px-5 py-3.5">
            <h3 className="text-[13px] font-semibold text-[#141413]">Payroll funding batches</h3>
            <span className="font-mono text-xs text-[#7A7974]">
              {snapshot.report.shieldBatches.length}
            </span>
          </div>
          <div className="divide-y divide-[#141413]/[0.06]">
            {snapshot.report.shieldBatches.map((s) => (
              <div
                key={s.txHash}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div className="min-w-0 truncate">
                  <span className="font-mono font-medium text-[#141413]">
                    Batch #{s.batchId.toString()}
                  </span>
                  <span className="ml-2 text-[#7A7974]">
                    {s.invoiceIds.map((id) => `#${id}`).join(", ")}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="tabular-nums font-mono font-medium text-[#141413]">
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
                "flex items-center justify-between rounded-[10px] p-4 shadow-[inset_0_0_0_1px_rgba(20,20,19,0.06)]",
                unlocked && liveInspectedRow.auditorView ? "bg-[#EAF5F0]/65" : "bg-[#F7F6F2]",
              )}
            >
              <div>
                <p className="text-xs font-medium text-[#7A7974]">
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
                    <p className="tabular-nums font-mono text-[26px] font-medium leading-tight text-[#141413]">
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
              <p className="font-medium text-[#141413]">Accounts</p>
              <div className="divide-y divide-[#141413]/[0.06] rounded-[10px] border border-[#141413]/[0.07]">
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">From</span>
                  <CopyChip value={liveInspectedRow.from} explorerKind="account" />
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">To</span>
                  <CopyChip value={liveInspectedRow.to} explorerKind="account" />
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-[#7A7974]">Integrity check</span>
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
              <p className="font-medium text-[#141413]">On-chain encrypted payload (Grumpkin)</p>
              <div className="space-y-3 rounded-[10px] border border-[#141413]/[0.07] bg-[#FAF9F6] p-4 font-mono text-[11px] break-all text-[#2F2F2C]">
                <div>
                  <span className="block text-[10px] uppercase text-[#8A8983]">
                    r_e (Ephemeral public key)
                  </span>
                  {liveInspectedRow.publicView.ephemeralKeyHex}
                </div>
                <div className="border-t border-[#141413]/[0.06] pt-2.5">
                  <span className="block text-[10px] uppercase text-[#8A8983]">
                    v_tilde (Encrypted payout amount)
                  </span>
                  {liveInspectedRow.publicView.encryptedAmountHex}
                </div>
                <div className="border-t border-[#141413]/[0.06] pt-2.5">
                  <span className="block text-[10px] uppercase text-[#8A8983]">
                    v_aud_s (Accountant view channel)
                  </span>
                  {liveInspectedRow.publicView.auditorCipherHex}
                </div>
              </div>
            </div>

            <a
              href={`${STELLAR_TESTNET.explorerBaseUrl}/tx/${liveInspectedRow.txHash}`}
              target="_blank"
              rel="noreferrer"
              className="vire-press flex items-center justify-between rounded-[9px] bg-[#141413] px-4 py-2.5 text-xs font-medium text-[#F8F8F6] hover:bg-[#272724]"
            >
              <span className="font-mono">
                {liveInspectedRow.txHash.slice(0, 12)}…{liveInspectedRow.txHash.slice(-10)}
              </span>
              <span className="inline-flex items-center gap-1">
                Verify on Stellar Expert
                <ArrowUpRight size={13} weight="bold" />
              </span>
            </a>
          </div>
        )}
      </InspectorSheet>
    </div>
  );
}
