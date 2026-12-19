import React from "react";
import { ArrowRight, LockSimple } from "@phosphor-icons/react";
import { formatUsdc } from "@opal/sdk";
import type { WorkspaceSnapshot } from "../lib/opal-runtime";

/**
 * Plain-English 4-stage business capital flow bar:
 * Collected from Clients -> Operating Balance -> Private Payroll Pool -> Paid Privately.
 * Surfaces technical Protocol 30 labels only when `inspectorMode` is enabled.
 */
export function TreasuryFlowBar({
  snapshot,
  inspectorMode,
  onSelectStage,
}: {
  snapshot: WorkspaceSnapshot;
  inspectorMode: boolean;
  onSelectStage: (stage: "invoice" | "shield" | "pay" | "auditor") => void;
}) {
  const inbound = snapshot.report.totals.totalInboundMuxed;
  const operatingBalance = snapshot.report.vaultStats.liveBalance;
  const movedToPayroll = snapshot.report.vaultStats.totalShielded;
  const payoutCount = snapshot.report.payrollEntries.filter((e) => e.type === "transfer").length;
  const payrollSharePct =
    inbound > 0n
      ? Math.min(100, Math.round((Number(movedToPayroll) / Number(inbound)) * 100))
      : 0;

  return (
    <div className="opal-surface overflow-hidden">
      <div className="grid grid-cols-1 divide-y divide-[#0B0D11]/[0.07] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {/* Stage 1: Collected from Clients */}
        <button
          type="button"
          onClick={() => onSelectStage("invoice")}
          className="group relative flex cursor-pointer flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#F7F9FB]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#667085]">
              {inspectorMode ? "01 · CAP-84 Inbound" : "Collected from clients"}
            </span>
            <ArrowRight
              size={12}
              weight="bold"
              className="text-[#CBD5E1] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0B0D11]"
            />
          </div>
          <p className="tabular-nums mt-2.5 font-mono text-[23px] font-medium tracking-[-0.03em] text-[#0B0D11]">
            {formatUsdc(inbound)}
          </p>
          <p className="mt-1 text-[11.5px] text-[#667085]">
            {inspectorMode
              ? `${snapshot.report.inboundMuxedDeposits.length} W-deposits · 1 contract`
              : `${snapshot.report.inboundMuxedDeposits.length} payments settled`}
          </p>
        </button>

        {/* Stage 2: Operating Balance */}
        <button
          type="button"
          onClick={() => onSelectStage("shield")}
          className="group relative flex cursor-pointer flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#F7F9FB]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#667085]">
              {inspectorMode ? "02 · Vault Reserve (C_vault)" : "Operating balance"}
            </span>
            <ArrowRight
              size={12}
              weight="bold"
              className="text-[#CBD5E1] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0B0D11]"
            />
          </div>
          <p className="tabular-nums mt-2.5 font-mono text-[23px] font-medium tracking-[-0.03em] text-[#0B0D11]">
            {formatUsdc(operatingBalance)}
          </p>
          <p className="mt-1 text-[11.5px] text-[#667085]">
            {inspectorMode ? "Unshielded oUSDC on C_vault" : "Available to fund payroll"}
          </p>
        </button>

        {/* Stage 3: Private Payroll Balance */}
        <button
          type="button"
          onClick={() => onSelectStage("pay")}
          className="group relative flex cursor-pointer flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#F7F9FB]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#667085]">
              {inspectorMode ? "03 · Shielded Payroll Pool" : "Private payroll balance"}
            </span>
            <LockSimple size={12} weight="bold" className="text-[#0A6B63]" />
          </div>
          <p className="tabular-nums mt-2.5 font-mono text-[23px] font-medium tracking-[-0.03em] text-[#0B0D11]">
            {formatUsdc(snapshot.company.totalConfidential)}
          </p>
          <p className="mt-1 text-[11.5px] text-[#0A6B63]">
            {inspectorMode
              ? `${formatUsdc(movedToPayroll)} shielded (${snapshot.report.vaultStats.batchCount.toString()} batches)`
              : `${formatUsdc(movedToPayroll)} funded to date`}
          </p>
        </button>

        {/* Stage 4: Paid Privately */}
        <button
          type="button"
          onClick={() => onSelectStage("auditor")}
          className="group relative flex cursor-pointer flex-col justify-between bg-[#F7F9FB]/80 p-5 text-left transition-colors duration-150 hover:bg-[#EDF2F7]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#667085]">
              {inspectorMode ? "04 · Private Payroll (UltraHonk)" : "Paid privately"}
            </span>
            <ArrowRight
              size={12}
              weight="bold"
              className="text-[#CBD5E1] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0B0D11]"
            />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <p className="tabular-nums font-mono text-[23px] font-medium tracking-[-0.03em] text-[#0B0D11]">
              {payoutCount}
            </p>
            <span className="text-xs text-[#667085]">
              {inspectorMode ? "UltraHonk txs" : "private payouts"}
            </span>
          </div>
          <p className="mt-1 text-[11.5px] text-[#475467] group-hover:text-[#0B0D11]">
            Opaque publicly · Open Auditor View
          </p>
        </button>
      </div>

      {/* Subtle Optical Capital Flow Rail */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#0B0D11]/[0.06] bg-[#F7F9FB] px-5 py-2.5">
        <div className="flex items-center gap-2.5 text-[11.5px] text-[#667085]">
          <span className="inline-flex h-2 w-2 rounded-full bg-[#0A6B63]" />
          <span>
            <strong className="tabular-nums font-mono font-medium text-[#0B0D11]">
              {payrollSharePct}%
            </strong>{" "}
            {inspectorMode
              ? "of CAP-84 revenue routed through proofless lump-sum shield into confidential payouts"
              : "of client revenue moved into private payroll while keeping individual salaries confidential"}
          </span>
        </div>

        <svg
          viewBox="0 0 220 14"
          className="hidden h-3.5 w-52 shrink-0 sm:block"
          aria-hidden="true"
        >
          <line x1="6" y1="7" x2="214" y2="7" stroke="rgba(11,13,17,0.12)" strokeWidth="1.25" />
          <line
            x1="6"
            y1="7"
            x2={Math.max(16, Math.round(6 + (208 * payrollSharePct) / 100))}
            y2="7"
            stroke="#0B0D11"
            strokeWidth="1.5"
            className="opal-flow-line"
          />
          <circle cx="6" cy="7" r="3" fill="#0B0D11" />
          <circle cx="76" cy="7" r="2.75" fill="#0B0D11" />
          <circle cx="146" cy="7" r="2.75" fill="#0A6B63" />
          <circle cx="214" cy="7" r="3" fill="#0A6B63" />
        </svg>
      </div>
    </div>
  );
}
