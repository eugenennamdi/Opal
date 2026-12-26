import React, { useState } from "react";
import {
  ArrowRight,
  Certificate,
  Eye,
  EyeSlash,
  FileText,
  LockSimple,
  ShieldCheck,
} from "@phosphor-icons/react";
import { formatUsdc } from "@opal/sdk";
import type { WorkspaceSnapshot } from "../lib/opal-runtime";
import {
  Button,
  CopyChip,
  OpalMark,
  SegmentedControl,
  Tag,
  XRayAmount,
  truncateMid,
  type SegmentOption,
} from "./ui/primitives";
import { cn } from "../lib/utils";

type PreviewMode = "public" | "auditor";

const PREVIEW_MODES: readonly SegmentOption<PreviewMode>[] = [
  { id: "public", label: "Public ledger", icon: <EyeSlash size={13} weight="bold" /> },
  { id: "auditor", label: "Auditor view", icon: <Eye size={13} weight="bold" /> },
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
      await onToggleAuditorPreview(mode === "auditor");
    } catch {
      // Error surfaced via App toast notification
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
    <div className="relative min-h-[100dvh] bg-[#F2F4F7] text-[#0B0D11]">
      <div className="opal-grain" aria-hidden="true" />

      {/* Functional Floating Translucent Glass Navigation Capsule */}
      <div className="sticky top-4 z-30 mx-auto max-w-[1120px] px-4 sm:px-8">
        <header className="opal-glass-pill flex h-[54px] items-center justify-between gap-4 rounded-full px-3 pl-4">
          <div className="flex items-center gap-2.5">
            <OpalMark className="h-[26px] w-[26px]" />
            <span className="text-[15.5px] font-semibold tracking-[-0.035em] text-[#0B0D11]">
              Opal
            </span>
            <span className="hidden items-center gap-2 text-xs text-[#667085] md:inline-flex">
              <span aria-hidden="true" className="text-[#CBD5E1]">
                /
              </span>
              Confidential Payroll &amp; Invoicing
            </span>
          </div>

          <nav aria-label="Primary navigation" className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onLaunchWorkspace("auditor")}
              className="hidden rounded-full px-3 sm:inline-flex"
            >
              Auditor View
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => onLaunchWorkspace("company")}
              className="rounded-full px-4"
            >
              Open Treasury
              <ArrowRight size={13} weight="bold" />
            </Button>
          </nav>
        </header>
      </div>

      {/* Main Focused Showcase */}
      <main className="mx-auto max-w-[1120px] px-5 pb-20 pt-12 sm:px-8 lg:pt-16">
        {/* Hero Grid: Left Optical Thesis (max 4 elements) · Right Live Interactive X-Ray Bezel */}
        <section className="opal-stagger grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 text-[11.5px] font-medium text-[#475467] shadow-[0_0_0_1px_rgba(11,13,17,0.08)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0A6B63]" />
              Live on Stellar Protocol 30 Testnet
            </div>

            <h1 className="font-display mt-5 text-[42px] leading-[1.03] tracking-[-0.042em] text-[#0B0D11] sm:text-[52px]">
              Opaque on-chain.
              <br />
              <span className="text-[#0A6B63]">Crystal-clear</span>{" "}
              <span className="text-[#667085]">with the right key.</span>
            </h1>

            <p className="mt-5 max-w-[44ch] text-[15px] leading-[1.6] text-[#475467]">
              Collect client invoices on unique Stellar addresses and pay teams privately, with
              read-only auditor view keys and employee income proofs.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="default"
                size="lg"
                onClick={() => onLaunchWorkspace("company")}
                className="group rounded-full px-5"
              >
                Open Opal Treasury
                <ArrowRight
                  size={14}
                  weight="bold"
                  className="transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => onLaunchWorkspace("employee")}
                className="rounded-full px-5"
              >
                Try Proof of Income
              </Button>
            </div>
          </div>

          {/* Right 7 cols: Machined Double-Bezel Live Opal X-Ray Ledger */}
          <div className="lg:col-span-7">
            <div className="opal-bezel">
              <div className="overflow-hidden rounded-[13px] bg-white shadow-[0_0_0_1px_rgba(11,13,17,0.06)]">
                {/* Interactive Optical Lens Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B0D11]/[0.07] bg-[#F7F9FB] px-5 py-3.5">
                  <div>
                    <p className="text-xs font-semibold tracking-[-0.01em] text-[#0B0D11]">
                      Opal X-Ray Ledger · Live Payroll Run
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Real confidential payouts settled on Stellar Testnet
                    </p>
                  </div>

                  <SegmentedControl
                    ariaLabel="Toggle public ledger vs auditor view"
                    options={PREVIEW_MODES}
                    value={auditorUnlocked ? "auditor" : "public"}
                    onChange={(m) => void handlePreviewToggle(m)}
                    variant="ink"
                  />
                </div>

                {/* Functional Refractive Lens Status Bar */}
                <div
                  className={cn(
                    "flex items-center justify-between gap-3 border-b border-[#0B0D11]/[0.06] px-5 py-2.5 text-xs transition-colors duration-200",
                    auditorUnlocked
                      ? "opal-glass-lens text-[#0A6B63]"
                      : "bg-[#F9FAFB] text-[#475467]",
                  )}
                >
                  <span className="inline-flex items-center gap-2 font-medium">
                    {auditorUnlocked ? (
                      <>
                        <ShieldCheck size={14} weight="bold" />
                        Auditor View Key active. Exact payouts decrypted with zero spend access.
                      </>
                    ) : (
                      <>
                        <LockSimple size={14} weight="bold" className="text-[#B42318]" />
                        Public Stellar ledger. Coworkers and competitors cannot read any salary.
                      </>
                    )}
                  </span>
                </div>

                {/* Pure Solid High-Contrast Financial Rows (Zero blur over financial numbers) */}
                <div className="divide-y divide-[#0B0D11]/[0.06]">
                  {loading ? (
                    <div className="space-y-3 p-5">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="opal-skeleton h-12 w-full rounded-[9px]" />
                      ))}
                    </div>
                  ) : previewRows.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2.5 px-5 py-8 text-center text-xs text-[#667085]">
                      <p className="max-w-[44ch]">
                        No recent confidential payouts are inside the 7-day Testnet RPC window yet.
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onLaunchWorkspace("company")}
                      >
                        Run a live private payout in Treasury
                        <ArrowRight size={12} weight="bold" />
                      </Button>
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
                              <span className="text-[13.5px] font-medium text-[#0B0D11]">
                                {name}
                              </span>
                              <span className="text-xs text-[#667085]">· {role}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#667085]">
                              <span className="truncate">
                                {auditorUnlocked
                                  ? `Ledger #${row.ledger} · Dual-channel verified`
                                  : `v_tilde ${row.publicView.encryptedAmountHex.slice(0, 16)}…`}
                              </span>
                              <CopyChip value={row.txHash} explorerKind="tx" />
                            </div>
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
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#0B0D11]/[0.07] bg-[#F7F9FB] px-5 py-3.5">
                  <div className="flex items-center gap-2 text-xs text-[#475467]">
                    <span>Payroll run total ({previewRows.length}):</span>
                    {auditorUnlocked && totalPreviewPayroll > 0n ? (
                      <span className="tabular-nums font-mono font-semibold text-[#0A6B63]">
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
                      onClick={() => void handlePreviewToggle("auditor")}
                      className="opal-press inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#0B0D11] underline decoration-[#0B0D11]/25 underline-offset-4 hover:decoration-[#0B0D11]"
                    >
                      <Eye size={13} weight="bold" />
                      Unlock with Auditor View Key
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onLaunchWorkspace("auditor")}
                      className="opal-press inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#0A6B63] hover:underline"
                    >
                      Open full X-Ray Ledger
                      <ArrowRight size={12} weight="bold" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Optical Architecture Bento (Obsidian Monolith Hero Cell + 2 Porcelain Cells) */}
        <section className="mt-20 border-t border-[#0B0D11]/[0.08] pt-14">
          <h2 className="font-display max-w-[24ch] text-[30px] leading-[1.08] tracking-[-0.036em] text-[#0B0D11] sm:text-[36px]">
            One workflow from client invoice to private payday.
          </h2>
          <p className="mt-3 max-w-[56ch] text-sm leading-relaxed text-[#475467]">
            Built natively on Stellar Protocol 30 so accounting stays clean on the way in, salaries
            stay opaque on the way out, and auditors never hold spend keys.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Featured Volcanic Obsidian Optical Panel (7 cols) */}
            <button
              type="button"
              onClick={() => onLaunchWorkspace("company")}
              className="opal-certificate opal-press group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[16px] p-7 text-left text-white lg:col-span-7"
            >
              {/* Subtle 28° optical glass plane echo */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 top-0 h-full w-44 -skew-x-[26deg] bg-gradient-to-b from-[#14B8A6]/18 via-[#14B8A6]/5 to-transparent"
              />
              <div className="relative flex items-center justify-between">
                <OpalMark variant="porcelain" className="h-8 w-8" />
                <Tag tone="dark" dot>
                  In-browser UltraHonk
                </Tag>
              </div>

              <div className="relative mt-10">
                <h3 className="font-display text-[24px] font-medium tracking-[-0.03em] text-white sm:text-[26px]">
                  Pay teams with opaque salaries
                </h3>
                <p className="mt-2.5 max-w-[46ch] text-[13.5px] leading-relaxed text-[#CBD5E1]">
                  Pool collected revenue into a lump-sum payroll budget, then disburse team and
                  contractor pay privately. Proofs generate inside the browser in ~3 seconds with
                  zero backend database.
                </p>
              </div>

              <span className="relative mt-7 inline-flex w-fit items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#14B8A6]">
                Launch Payroll Workspace
                <ArrowRight
                  size={12}
                  weight="bold"
                  className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </span>
            </button>

            {/* Right 5 cols: Stacked Two Distinct Companion Panels */}
            <div className="grid grid-cols-1 gap-5 lg:col-span-5">
              <button
                type="button"
                onClick={() => onLaunchWorkspace("customer")}
                className="opal-surface opal-surface-interactive group flex cursor-pointer flex-col justify-between p-6 text-left"
              >
                <div>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#F2F4F7] text-[#0B0D11]">
                    <FileText size={16} weight="regular" />
                  </span>
                  <h3 className="mt-4 text-[15.5px] font-semibold tracking-[-0.018em] text-[#0B0D11]">
                    One vault, unlimited deposit addresses
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#475467]">
                    Every invoice derives a deterministic CAP-84 address routed directly into your
                    single treasury contract with zero per-invoice deploys.
                  </p>
                </div>
                <span className="mt-5 inline-flex w-fit items-center gap-1 whitespace-nowrap text-xs font-medium text-[#0B0D11] group-hover:text-[#0A6B63]">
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
                onClick={() => onLaunchWorkspace("employee")}
                className="group flex cursor-pointer flex-col justify-between rounded-[13px] bg-[#EDF7F6]/75 p-6 text-left shadow-[inset_0_0_0_1px_rgba(10,107,99,0.16)] transition-shadow duration-200 hover:shadow-[inset_0_0_0_1px_rgba(10,107,99,0.3),0_8px_20px_-8px_rgba(10,107,99,0.14)]"
              >
                <div>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] bg-white text-[#0A6B63] shadow-[0_0_0_1px_rgba(10,107,99,0.14)]">
                    <Certificate size={16} weight="regular" />
                  </span>
                  <h3 className="mt-4 text-[15.5px] font-semibold tracking-[-0.018em] text-[#0B0D11]">
                    Selective disclosure for banks and auditors
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#475467]">
                    Export read-only auditor view keys for accountants, and let employees prove an
                    exact paycheck to any landlord without revealing coworkers.
                  </p>
                </div>
                <span className="mt-5 inline-flex w-fit items-center gap-1 whitespace-nowrap text-xs font-medium text-[#0A6B63]">
                  Inspect Proof of Income
                  <ArrowRight
                    size={12}
                    weight="bold"
                    className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Quiet Protocol 30 Architecture Strip */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-[13px] bg-white px-6 py-4 text-xs text-[#475467] shadow-[var(--shadow-hairline)]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="font-semibold text-[#0B0D11]">Stellar Protocol 30</span>
            <span>CAP-84 Muxed Addresses</span>
            <span>OpenZeppelin Confidential Tokens</span>
            <span>Noir UltraHonk</span>
            <span>OpenZeppelin Relayer Channels</span>
          </div>
          <button
            type="button"
            onClick={() => onLaunchWorkspace("company", { inspector: true })}
            className="opal-press cursor-pointer font-medium text-[#0B0D11] underline decoration-[#0B0D11]/25 underline-offset-4 hover:decoration-[#0B0D11]"
          >
            Protocol 30 Inspector
          </button>
        </footer>
      </main>
    </div>
  );
}
