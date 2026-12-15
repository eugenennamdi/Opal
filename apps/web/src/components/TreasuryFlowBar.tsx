import React from "react";
import { ArrowRight, LockSimple } from "@phosphor-icons/react";
import { formatUsdc } from "@vire/sdk";
import type { WorkspaceSnapshot } from "../lib/vire-runtime";

/**
 * Hairline SVG closed-loop Protocol 30 treasury pipeline visualizer:
 * CAP-84 Inbound W... Invoices -> Single Vault Reserve -> Proofless Lump-Sum Shield -> Private Payroll.
 */
export function TreasuryFlowBar({
  snapshot,
  onSelectStage,
}: {
  snapshot: WorkspaceSnapshot;
  onSelectStage: (stage: "invoice" | "shield" | "pay" | "auditor") => void;
}) {
  const inbound = snapshot.report.totals.totalInboundMuxed;
  const vaultReserve = snapshot.report.vaultStats.liveBalance;
  const shielded = snapshot.report.vaultStats.totalShielded;
  const payoutCount = snapshot.report.payrollEntries.filter((e) => e.type === "transfer").length;
  const shieldedPct =
    inbound > 0n ? Math.min(100, Math.round((Number(shielded) / Number(inbound)) * 100)) : 0;

  return (
    <div className="vire-surface overflow-hidden">
      <div className="grid grid-cols-1 divide-y divide-[#141413]/[0.07] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {/* Stage 1: Inbound CAP-84 */}
        <button
          type="button"
          onClick={() => onSelectStage("invoice")}
          className="group relative flex cursor-pointer flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#FAF9F6]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
              01 · CAP-84 Inbound
            </span>
            <ArrowRight
              size={12}
              weight="bold"
              className="text-[#C4C3BD] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#141413]"
            />
          </div>
          <p className="tabular-nums mt-2.5 font-mono text-[23px] font-medium tracking-[-0.03em] text-[#141413]">
            {formatUsdc(inbound)}
          </p>
          <p className="mt-1 text-[11.5px] text-[#7A7974]">
            {snapshot.report.inboundMuxedDeposits.length} W-deposits · 1 contract
          </p>
        </button>

        {/* Stage 2: Public Vault Reserve */}
        <button
          type="button"
          onClick={() => onSelectStage("shield")}
          className="group relative flex cursor-pointer flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#FAF9F6]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
              02 · Vault Reserve
            </span>
            <ArrowRight
              size={12}
              weight="bold"
              className="text-[#C4C3BD] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#141413]"
            />
          </div>
          <p className="tabular-nums mt-2.5 font-mono text-[23px] font-medium tracking-[-0.03em] text-[#141413]">
            {formatUsdc(vaultReserve)}
          </p>
          <p className="mt-1 text-[11.5px] text-[#7A7974]">
            Unshielded vUSDC on C_vault
          </p>
        </button>

        {/* Stage 3: Proofless Shielded Payroll Pool */}
        <button
          type="button"
          onClick={() => onSelectStage("pay")}
          className="group relative flex cursor-pointer flex-col justify-between p-5 text-left transition-colors duration-150 hover:bg-[#FAF9F6]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
              03 · Shielded Pool
            </span>
            <LockSimple size={12} weight="bold" className="text-[#0E6F4E]" />
          </div>
          <p className="tabular-nums mt-2.5 font-mono text-[23px] font-medium tracking-[-0.03em] text-[#141413]">
            {formatUsdc(snapshot.company.totalConfidential)}
          </p>
          <p className="mt-1 text-[11.5px] text-[#0E6F4E]">
            {formatUsdc(shielded)} shielded ({snapshot.report.vaultStats.batchCount.toString()} batches)
          </p>
        </button>

        {/* Stage 4: Encrypted Private Payroll -> Auditor X-Ray */}
        <button
          type="button"
          onClick={() => onSelectStage("auditor")}
          className="group relative flex cursor-pointer flex-col justify-between bg-[#FAF9F6]/70 p-5 text-left transition-colors duration-150 hover:bg-[#F4F3EE]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
              04 · Private Payroll
            </span>
            <ArrowRight
              size={12}
              weight="bold"
              className="text-[#C4C3BD] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#141413]"
            />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <p className="tabular-nums font-mono text-[23px] font-medium tracking-[-0.03em] text-[#141413]">
              {payoutCount}
            </p>
            <span className="font-mono text-xs text-[#7A7974]">UltraHonk txs</span>
          </div>
          <p className="mt-1 text-[11.5px] text-[#52514D] group-hover:text-[#141413]">
            Hidden on-chain · Inspect in X-Ray
          </p>
        </button>
      </div>

      {/* Subtle Architectural SVG Telemetry Rail */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#141413]/[0.06] bg-[#FBFBF9] px-5 py-2.5">
        <div className="flex items-center gap-2.5 text-[11.5px] text-[#7A7974]">
          <span className="inline-flex h-2 w-2 rounded-full bg-[#141413]" />
          <span>
            <strong className="tabular-nums font-mono font-medium text-[#141413]">
              {shieldedPct}%
            </strong>{" "}
            of CAP-84 revenue routed through proofless lump-sum shield into confidential payouts
          </span>
        </div>

        {/* Hairline SVG pipeline flow graphic */}
        <svg
          viewBox="0 0 220 14"
          className="hidden h-3.5 w-52 shrink-0 sm:block"
          aria-hidden="true"
        >
          <line x1="6" y1="7" x2="214" y2="7" stroke="rgba(20,20,19,0.12)" strokeWidth="1.25" />
          <line
            x1="6"
            y1="7"
            x2={Math.max(16, Math.round(6 + (208 * shieldedPct) / 100))}
            y2="7"
            stroke="#141413"
            strokeWidth="1.5"
            className="vire-flow-line"
          />
          <circle cx="6" cy="7" r="3" fill="#141413" />
          <circle cx="76" cy="7" r="2.75" fill="#141413" />
          <circle cx="146" cy="7" r="2.75" fill="#0E6F4E" />
          <circle cx="214" cy="7" r="3" fill="#0E6F4E" />
        </svg>
      </div>
    </div>
  );
}
