import React, { useState } from "react";
import {
  DownloadSimple,
  Eye,
  EyeSlash,
  Key,
  Lock,
  LockOpen,
  ShieldCheck,
} from "@phosphor-icons/react";
import { exportAuditCsv, formatUsdc } from "@vire/sdk";
import type { WorkspaceSnapshot } from "../lib/vire-runtime";
import { Badge, CopyChip, truncateMid } from "./UiPrimitives";

export function AuditorView({
  snapshot,
  auditorKeyInput,
  onApplyAuditorKey,
  onClearAuditorKey,
}: {
  snapshot: WorkspaceSnapshot;
  auditorKeyInput: string;
  onApplyAuditorKey: (hex: string) => Promise<void>;
  onClearAuditorKey: () => Promise<void>;
}) {
  const [draftKey, setDraftKey] = useState(auditorKeyInput);
  const [loading, setLoading] = useState(false);

  const unlocked = snapshot.report.totals.auditorUnlocked;
  const demoViewKey = snapshot.deployment.sandbox.auditor.viewKeyHex;

  const labelFor = (addr: string) =>
    snapshot.addressLabels[addr] ?? truncateMid(addr, 6, 5);

  const handleLoadDemoKey = async () => {
    setLoading(true);
    try {
      setDraftKey(demoViewKey);
      await onApplyAuditorKey(demoViewKey);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await onApplyAuditorKey(draftKey);
    } finally {
      setLoading(false);
    }
  };

  const handleLock = async () => {
    setLoading(true);
    try {
      setDraftKey("");
      await onClearAuditorKey();
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportAuditCsv(snapshot.report, snapshot.addressLabels);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vire-reconciliation-ledger-${snapshot.latestLedger}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-enter space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EAEAEA] pb-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
            Compliance & Accounting · Scoped Read-Only Auditor View Key (auditor_id ={" "}
            {snapshot.deployment.auditorId})
          </p>
          <h1 className="font-editorial mt-1.5 text-3xl font-medium text-[#111111] sm:text-4xl">
            X-Ray Ledger: Public Chain vs. Auditor Books.
          </h1>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="vire-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
        >
          <DownloadSimple size={15} weight="bold" />
          Export Reconciled CSV
        </button>
      </div>

      {/* Read-Only Auditor View Key Toggle Bar */}
      <div
        className={`vire-card p-5 ${
          unlocked ? "border-[#D4E4D2] bg-[#EDF3EC]/35" : "border-[#EAEAEA] bg-white"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {unlocked ? (
              <LockOpen size={20} weight="bold" className="mt-0.5 text-[#346538]" />
            ) : (
              <Lock size={20} weight="bold" className="mt-0.5 text-[#9F2F2D]" />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#111111]">
                  {unlocked
                    ? "Auditor View Unlocked (Read-Only Decryption Active)"
                    : "Public Chain View (What Competitors & Stellar Expert See)"}
                </h2>
                <Badge tone={unlocked ? "green" : "red"}>
                  {unlocked ? "Zero Spend Authority" : "Amounts Encrypted"}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-[#5B5B57]">
                {unlocked
                  ? "Client-side Grumpkin decryption active. Every confidential payout below is decrypted directly from Protocol 30 Testnet events with dual-channel circuit agreement."
                  : "No auditor key loaded. Toggle Auditor View to decrypt exact payroll amounts client-side without employee cooperation or holding any spending keys."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {unlocked ? (
              <button
                type="button"
                disabled={loading}
                onClick={handleLock}
                className="vire-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <EyeSlash size={15} weight="bold" />
                Switch to Public X-Ray View
              </button>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={handleLoadDemoKey}
                className="vire-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <Eye size={15} weight="bold" />
                {loading ? "Decrypting Events…" : "Load Read-Only Auditor View Key"}
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleApplyManual} className="mt-4 flex flex-wrap gap-2 border-t border-[#EAEAEA] pt-3.5">
          <div className="relative flex-1">
            <Key
              size={14}
              weight="bold"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#787774]"
            />
            <input
              type="text"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="Paste 64-hex read-only Auditor View Key (Grumpkin scalar k_aud)..."
              className="w-full rounded-[6px] border border-[#E2E2DE] bg-white py-1.5 pl-8 pr-3 font-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !draftKey.trim()}
            className="vire-btn-secondary px-3.5 py-1.5 text-xs"
          >
            Decrypt with Key
          </button>
        </form>
      </div>

      {/* Penny-Accurate Reconciliation Totals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="vire-card p-5">
          <p className="text-xs font-medium text-[#787774]">1. Inbound CAP-84 Invoices</p>
          <p className="tabular-nums mt-2 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(snapshot.report.totals.totalInboundMuxed)}
          </p>
          <p className="mt-1 text-xs text-[#787774]">Public · {snapshot.report.inboundMuxedDeposits.length} W-deposits</p>
        </div>

        <div className="vire-card p-5">
          <p className="text-xs font-medium text-[#787774]">2. Lump-Sum Shielded</p>
          <p className="tabular-nums mt-2 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(snapshot.report.totals.totalShielded)}
          </p>
          <p className="mt-1 text-xs text-[#787774]">
            Proofless vault deposit · {snapshot.report.shieldBatches.length} batch(es)
          </p>
        </div>

        <div className="vire-card p-5">
          <p className="text-xs font-medium text-[#787774]">3. Confidential Payroll Out</p>
          <p className="tabular-nums mt-2 font-mono text-2xl font-semibold text-[#111111]">
            {unlocked ? formatUsdc(snapshot.report.totals.totalDecryptedPayrollOut) : "ENCRYPTED"}
          </p>
          <div className="mt-1.5">
            {unlocked ? (
              <Badge tone="green">
                <ShieldCheck size={12} weight="bold" />
                Dual-Channel Verified
              </Badge>
            ) : (
              <Badge tone="red">Hidden On-Chain</Badge>
            )}
          </div>
        </div>

        <div className="vire-card p-5">
          <p className="text-xs font-medium text-[#787774]">4. Unshielded Vault Reserve</p>
          <p className="tabular-nums mt-2 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(snapshot.report.totals.unshieldedVaultBalance)}
          </p>
          <p className="mt-1 text-xs text-[#787774]">
            Live SAC balance on <code className="font-mono">C_vault</code>
          </p>
        </div>
      </div>

      {/* X-Ray Confidential Payroll Table */}
      <div className="vire-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEAEA] px-6 py-4">
          <div>
            <h3 className="text-sm font-semibold text-[#111111]">
              Confidential Payroll & Withdrawal Ledger ({snapshot.report.payrollEntries.length})
            </h3>
            <p className="mt-0.5 text-xs text-[#787774]">
              {unlocked
                ? "Showing raw on-chain ciphertexts alongside live client-side Auditor View Key decryption."
                : "Public chain explorer view: addresses are visible for compliance, while every transfer amount & balance is cryptographically hidden."}
            </p>
          </div>
          <Badge tone={unlocked ? "green" : "red"}>
            {unlocked ? "Auditor Decrypted" : "Public Chain X-Ray"}
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAEAEA] bg-[#F7F6F3] text-[11px] uppercase tracking-wider text-[#787774]">
                <th className="px-6 py-3 font-medium">Ledger / Tx</th>
                <th className="px-4 py-3 font-medium">Counterparties</th>
                <th className="px-4 py-3 font-medium">Raw Public Chain Data (Stellar Expert)</th>
                <th className="px-6 py-3 text-right font-medium">
                  {unlocked ? "Auditor Decrypted Amount" : "Public Amount"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {snapshot.report.payrollEntries.map((row) => (
                <tr key={row.cursor} className="hover:bg-[#FBFBFA]">
                  <td className="whitespace-nowrap px-6 py-3.5">
                    <div className="font-mono text-[#111111]">#{row.ledger}</div>
                    <div className="mt-1">
                      <CopyChip value={row.txHash} explorerKind="tx" />
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-[#111111]">
                      {labelFor(row.from)} → {labelFor(row.to)}
                    </div>
                    <div className="mt-1">
                      <Badge tone={row.type === "transfer" ? "blue" : "yellow"}>
                        {row.type === "transfer" ? "Confidential Transfer" : "Unshield Withdraw"}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[11px] text-[#5B5B57]">
                    <div>r_e: {row.publicView.ephemeralKeyHex.slice(0, 20)}…</div>
                    <div>v_tilde: {row.publicView.encryptedAmountHex.slice(0, 20)}…</div>
                    <div>v_aud_s: {row.publicView.auditorCipherHex.slice(0, 20)}…</div>
                  </td>
                  <td className="whitespace-nowrap px-6 py-3.5 text-right">
                    {unlocked && row.auditorView ? (
                      <div>
                        <p className="tabular-nums font-mono text-sm font-semibold text-[#346538]">
                          {formatUsdc(row.auditorView.amount)}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#787774]">
                          Post-bal: {formatUsdc(row.auditorView.senderPostBalance)}
                        </p>
                      </div>
                    ) : row.type === "withdraw" ? (
                      <Badge tone="yellow">Public Exit Boundary</Badge>
                    ) : (
                      <Badge tone="red">??? (Encrypted)</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Linked Inbound CAP-84 Invoices & Lump-Sum Shield Anchors */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="vire-card overflow-hidden">
          <div className="border-b border-[#EAEAEA] px-6 py-4">
            <h3 className="text-sm font-semibold text-[#111111]">
              Inbound CAP-84 Muxed Deposits ({snapshot.report.inboundMuxedDeposits.length})
            </h3>
          </div>
          <div className="divide-y divide-[#EAEAEA]">
            {snapshot.report.inboundMuxedDeposits.slice(0, 8).map((d, idx) => (
              <div
                key={`${d.txHash}-${idx}`}
                className="flex items-center justify-between px-6 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-[#111111]">
                    Invoice #{d.invoiceId.toString()}
                  </span>
                  <span className="ml-2 text-[#787774]">from {labelFor(d.from)}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="tabular-nums font-mono font-semibold text-[#111111]">
                    {formatUsdc(d.amount)}
                  </span>
                  <CopyChip value={d.txHash} explorerKind="tx" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="vire-card overflow-hidden">
          <div className="border-b border-[#EAEAEA] px-6 py-4">
            <h3 className="text-sm font-semibold text-[#111111]">
              Lump-Sum Shield Batches ({snapshot.report.shieldBatches.length})
            </h3>
          </div>
          <div className="divide-y divide-[#EAEAEA]">
            {snapshot.report.shieldBatches.map((s) => (
              <div
                key={s.txHash}
                className="flex items-center justify-between px-6 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-[#111111]">
                    Batch #{s.batchId.toString()}
                  </span>
                  <span className="ml-2 text-[#787774]">
                    linked invoices: {s.invoiceIds.map((id) => `#${id}`).join(", ")}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="tabular-nums font-mono font-semibold text-[#111111]">
                    {formatUsdc(s.amount)}
                  </span>
                  <CopyChip value={s.txHash} explorerKind="tx" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
