import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle,
  Eye,
  EyeSlash,
  FileText,
  LockSimple,
  ShieldCheck,
  Users,
} from "@phosphor-icons/react";
import { formatUsdc } from "@vire/sdk";
import type { WorkspaceSnapshot } from "../lib/vire-runtime";
import {
  Button,
  SegmentedControl,
  Tag,
  VireMark,
  XRayAmount,
  truncateMid,
  type SegmentOption,
} from "./ui/primitives";
import { cn } from "../lib/utils";

type PreviewMode = "public" | "accountant";

const PREVIEW_MODES: readonly SegmentOption<PreviewMode>[] = [
  { id: "public", label: "Public view", icon: <EyeSlash size={13} weight="bold" /> },
  { id: "accountant", label: "Accountant view", icon: <Eye size={13} weight="bold" /> },
];

export function LandingView({
  snapshot,
  loading,
  auditorUnlocked,
  onToggleAuditorPreview,
  onLaunchWorkspace,
}: {
  snapshot: WorkspaceSnapshot | null;
  loading: boolean;
  auditorUnlocked: boolean;
  onToggleAuditorPreview: (unlock: boolean) => Promise<void>;
  onLaunchWorkspace: (
    tab?: "company" | "customer" | "employee" | "auditor",
    opts?: { inspector?: boolean },
  ) => void;
}) {
  const [toggling, setToggling] = useState(false);

  const handlePreviewToggle = async (mode: PreviewMode) => {
    if (toggling) return;
    setToggling(true);
    try {
      await onToggleAuditorPreview(mode === "accountant");
    } finally {
      setToggling(false);
    }
  };

  // Pick the 3 core team payroll rows (Alice, Bob, Charlie) from live Testnet data
  const previewRows = (() => {
    if (!snapshot) return [];
    const transfers = snapshot.report.payrollEntries.filter((e) => e.type === "transfer");
    const seenRecipients = new Set<string>();
    const unique: typeof transfers = [];
    for (const row of transfers) {
      if (!seenRecipients.has(row.to)) {
        seenRecipients.add(row.to);
        unique.push(row);
      }
      if (unique.length === 3) break;
    }
    return unique;
  })();

  const labelFor = (addr: string) =>
    snapshot?.addressLabels[addr] ?? truncateMid(addr, 6, 5);

  const totalPreviewPayroll = previewRows.reduce(
    (sum, r) => sum + (r.auditorView?.amount ?? 0n),
    0n,
  );

  return (
    <div className="relative min-h-dvh bg-[#F8F8F6] text-[#141413]">
      <div className="vire-grain" aria-hidden="true" />

      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#141413]/[0.07] bg-[#F8F8F6]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1100px] items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <VireMark />
            <span className="text-[15px] font-semibold tracking-[-0.025em] text-[#141413]">
              Vire
            </span>
            <span className="hidden items-center gap-1.5 text-xs text-[#7A7974] sm:inline-flex">
              <span aria-hidden="true" className="text-[#D4D3CE]">
                /
              </span>
              Private Payroll &amp; Invoicing
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onLaunchWorkspace("auditor")}
              className="hidden sm:inline-flex"
            >
              Accountant View
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => onLaunchWorkspace("company")}
            >
              Open Live Workspace
              <ArrowRight size={13} weight="bold" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Focused Showcase */}
      <main className="mx-auto max-w-[1100px] px-5 pb-20 pt-14 sm:px-8 lg:pt-18">
        {/* Hero Grid: Left Plain-English Thesis · Right Live Interactive Public vs. Accountant Card */}
        <section className="vire-stagger grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left 5 cols: Crystal-Clear Story */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[11.5px] font-medium text-[#52514D] shadow-[0_0_0_1px_rgba(20,20,19,0.08)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0E6F4E]" />
              Live on Stellar Testnet
            </div>

            <h1 className="font-editorial mt-5 text-[42px] font-normal leading-[1.04] text-[#141413] sm:text-[50px]">
              Invoice clients normally.
              <br />
              Pay your team privately.
            </h1>

            <p className="mt-5 max-w-[46ch] text-[15px] leading-[1.6] text-[#52514D]">
              Businesses want instant stablecoin payments without exposing company revenue and
              employee salaries to the whole internet. Vire gives every client a unique deposit
              address, keeps payroll amounts private, and gives your accountant view-only access.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="default"
                size="lg"
                onClick={() => onLaunchWorkspace("company")}
              >
                Open Live Workspace
                <ArrowRight size={14} weight="bold" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => onLaunchWorkspace("employee")}
              >
                Try Income Verification
              </Button>
            </div>

            <p className="mt-4 text-xs text-[#7A7974]">
              Pre-funded sandbox · Zero setup · Real live Testnet proofs
            </p>
          </div>

          {/* Right 7 cols: Live Interactive Public vs. Accountant Preview Card */}
          <div className="lg:col-span-7">
            <div className="vire-surface overflow-hidden shadow-[0_0_0_1px_rgba(20,20,19,0.08),0_16px_44px_-16px_rgba(20,20,19,0.12)]">
              {/* Interactive Top Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#141413]/[0.07] bg-[#FBFBF9] px-5 py-3.5">
                <div>
                  <p className="text-xs font-semibold text-[#141413]">
                    Live Payroll Run · Meridian Labs
                  </p>
                  <p className="text-[11px] text-[#7A7974]">
                    Real transactions settled on Stellar Testnet
                  </p>
                </div>

                <SegmentedControl
                  ariaLabel="Toggle public vs accountant visibility"
                  options={PREVIEW_MODES}
                  value={auditorUnlocked ? "accountant" : "public"}
                  onChange={(m) => void handlePreviewToggle(m)}
                  variant="ink"
                />
              </div>

              {/* Status Banner Explaining Exactly What Changed */}
              <div
                className={cn(
                  "flex items-center justify-between gap-3 border-b border-[#141413]/[0.06] px-5 py-2.5 text-xs transition-colors duration-200",
                  auditorUnlocked ? "bg-[#EAF5F0]/60 text-[#0E6F4E]" : "bg-[#FAF9F6] text-[#52514D]",
                )}
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  {auditorUnlocked ? (
                    <>
                      <ShieldCheck size={14} weight="bold" />
                      Read-only accountant key active — exact amounts decrypted, zero spend access
                    </>
                  ) : (
                    <>
                      <LockSimple size={14} weight="bold" className="text-[#B42318]" />
                      Public blockchain view — coworkers and competitors cannot see anyone&apos;s salary
                    </>
                  )}
                </span>
              </div>

              {/* Live Payroll Rows */}
              <div className="divide-y divide-[#141413]/[0.06]">
                {loading || previewRows.length === 0 ? (
                  <div className="space-y-3 p-5">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="vire-skeleton h-12 w-full rounded-[8px]" />
                    ))}
                  </div>
                ) : (
                  previewRows.map((row) => {
                    const recipientLabel = labelFor(row.to);
                    const [name, role] = recipientLabel.includes("(")
                      ? [
                          recipientLabel.split("(")[0]!.trim(),
                          recipientLabel.split("(")[1]!.replace(")", "").trim(),
                        ]
                      : [recipientLabel, "Team member"];

                    return (
                      <div
                        key={row.cursor}
                        className="flex items-center justify-between gap-3 px-5 py-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="text-[13.5px] font-medium text-[#141413]">{name}</span>
                            <span className="text-xs text-[#7A7974]">· {role}</span>
                          </div>
                          <p className="mt-1 truncate font-mono text-[11px] text-[#8A8983]">
                            {auditorUnlocked
                              ? `Settled on Stellar Ledger #${row.ledger} · Verified match`
                              : `On-chain record: ${row.publicView.encryptedAmountHex.slice(0, 20)}…`}
                          </p>
                        </div>

                        <div className="shrink-0">
                          <XRayAmount
                            unlocked={auditorUnlocked && Boolean(row.auditorView)}
                            value={row.auditorView ? formatUsdc(row.auditorView.amount) : undefined}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Interactive Footer Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#141413]/[0.07] bg-[#FBFBF9] px-5 py-3.5">
                <div className="flex items-center gap-2 text-xs text-[#52514D]">
                  <span>Total payroll run:</span>
                  {auditorUnlocked && totalPreviewPayroll > 0n ? (
                    <span className="tabular-nums font-mono font-semibold text-[#0E6F4E]">
                      {formatUsdc(totalPreviewPayroll)}
                    </span>
                  ) : (
                    <Tag tone="crimson">Hidden on-chain</Tag>
                  )}
                </div>

                {!auditorUnlocked ? (
                  <button
                    type="button"
                    disabled={toggling || loading}
                    onClick={() => void handlePreviewToggle("accountant")}
                    className="vire-press inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#141413] underline decoration-[#141413]/30 underline-offset-4 hover:decoration-[#141413]"
                  >
                    <Eye size={13} weight="bold" />
                    Try unlocking with Accountant View Key
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onLaunchWorkspace("auditor")}
                    className="vire-press inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#0E6F4E] hover:underline"
                  >
                    Inspect full ledger
                    <ArrowRight size={12} weight="bold" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* How Businesses Use Vire — 3 Calm Plain-English Pillars */}
        <section className="mt-16 border-t border-[#141413]/[0.08] pt-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#7A7974]">
                How it works
              </p>
              <h2 className="font-editorial mt-1.5 text-[28px] font-normal text-[#141413] sm:text-[32px]">
                One simple workflow from client invoice to private payday.
              </h2>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            <button
              type="button"
              onClick={() => onLaunchWorkspace("customer")}
              className="vire-surface vire-surface-interactive group flex cursor-pointer flex-col justify-between p-6 text-left"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#F3F2EE] text-[#141413]">
                    <FileText size={16} weight="regular" />
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8983]">01</span>
                </div>
                <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Invoice every client cleanly
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#52514D]">
                  Every invoice gets its own unique deposit address automatically routed into your
                  single business account. Clients pay from any wallet—no new accounts or manual
                  reconciliation.
                </p>
              </div>
              <span className="mt-5 inline-flex w-fit items-center gap-1 whitespace-nowrap text-xs font-medium text-[#141413] group-hover:text-[#0E6F4E]">
                Preview Client Checkout
                <ArrowRight
                  size={12}
                  weight="bold"
                  className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onLaunchWorkspace("company")}
              className="vire-surface vire-surface-interactive group flex cursor-pointer flex-col justify-between p-6 text-left"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#F3F2EE] text-[#141413]">
                    <Users size={16} weight="regular" />
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8983]">02</span>
                </div>
                <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Pay teams with hidden salaries
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#52514D]">
                  Move a single payroll budget from your operating account, then pay employees and
                  contractors privately. Payments settle in seconds while exact compensation stays
                  confidential.
                </p>
              </div>
              <span className="mt-5 inline-flex w-fit items-center gap-1 whitespace-nowrap text-xs font-medium text-[#141413] group-hover:text-[#0E6F4E]">
                Open Treasury Overview
                <ArrowRight
                  size={12}
                  weight="bold"
                  className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onLaunchWorkspace("employee")}
              className="vire-surface vire-surface-interactive group flex cursor-pointer flex-col justify-between p-6 text-left"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#F3F2EE] text-[#141413]">
                    <CheckCircle size={16} weight="regular" />
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8983]">03</span>
                </div>
                <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-[#141413]">
                  Audit-ready for accountants &amp; banks
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#52514D]">
                  Share a read-only view key with your accountant for penny-accurate books—and let
                  employees generate a verified Income Letter for a landlord or bank in one click.
                </p>
              </div>
              <span className="mt-5 inline-flex w-fit items-center gap-1 whitespace-nowrap text-xs font-medium text-[#141413] group-hover:text-[#0E6F4E]">
                Try Income Verification
                <ArrowRight
                  size={12}
                  weight="bold"
                  className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </span>
            </button>
          </div>
        </section>

        {/* Quiet Technical Credibility Strip (For Judges & Engineers) */}
        <section className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-[12px] bg-[#F1F0EB] px-6 py-4 text-xs text-[#52514D]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="font-medium text-[#141413]">Powered by Stellar Protocol 30</span>
            <span>Muxed deposit addresses (CAP-84)</span>
            <span>OpenZeppelin Confidential Tokens</span>
            <span>In-browser Noir UltraHonk proofs</span>
            <span>Passkey Smart Accounts</span>
          </div>
          <button
            type="button"
            onClick={() => onLaunchWorkspace("company", { inspector: true })}
            className="vire-press cursor-pointer font-medium text-[#141413] underline decoration-[#141413]/30 underline-offset-4 hover:decoration-[#141413]"
          >
            Open with Protocol 30 Inspector
          </button>
        </section>
      </main>
    </div>
  );
}
