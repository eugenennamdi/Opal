import React, { useCallback, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import {
  ArrowsClockwise,
  Buildings,
  Eye,
  Fingerprint,
  LockSimple,
  MagnifyingGlass,
  Receipt,
  UserCircle,
} from "@phosphor-icons/react";
import {
  STELLAR_TESTNET,
  exportAuditCsv,
  type ConnectedPasskeyWallet,
  type TransferEvent,
} from "@vire/sdk";
import {
  vireRuntime,
  type InvoiceRecord,
  type ProofOfIncomeArtifact,
  type WorkspaceSnapshot,
} from "./lib/vire-runtime";
import { getBrowserProverCapabilities } from "./lib/prover";
import {
  Button,
  CopyChip,
  SegmentedControl,
  VireMark,
  WorkspaceSkeleton,
  type SegmentOption,
} from "./components/ui/primitives";
import { CommandMenu } from "./components/CommandMenu";
import { CompanyView } from "./components/CompanyView";
import { CustomerView } from "./components/CustomerView";
import { EmployeeView } from "./components/EmployeeView";
import { AuditorView } from "./components/AuditorView";
import { PasskeyModal } from "./components/PasskeyModal";
import { cn } from "./lib/utils";

type RoleTab = "company" | "customer" | "employee" | "auditor";

const MOBILE_TABS: readonly SegmentOption<RoleTab>[] = [
  { id: "company", label: "Treasury" },
  { id: "customer", label: "Customer" },
  { id: "employee", label: "Employee" },
  { id: "auditor", label: "Auditor" },
];

export function App() {
  const [tab, setTab] = useState<RoleTab>("company");
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [auditorKey, setAuditorKey] = useState("");
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [inspectedInvoice, setInspectedInvoice] = useState<InvoiceRecord | null>(null);
  const [connectedPasskey, setConnectedPasskey] = useState<ConnectedPasskeyWallet | null>(null);

  const proverCaps = getBrowserProverCapabilities();

  const refresh = useCallback(
    async (keyOverride?: string, opts?: { silent?: boolean }) => {
      const effectiveKey = keyOverride !== undefined ? keyOverride : auditorKey;
      if (snapshot) {
        setSyncing(true);
      } else {
        setLoading(true);
      }
      try {
        const next = await vireRuntime.loadWorkspace(effectiveKey || undefined);
        setSnapshot(next);
      } catch (err) {
        if (!opts?.silent) {
          toast.error("Failed to sync Stellar Protocol 30 Testnet", {
            description: String((err as Error)?.message ?? err),
          });
        }
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [auditorKey, snapshot],
  );

  useEffect(() => {
    void refresh("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Command Menu) and 1-4 (instant workspace switch)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || passkeyOpen || commandOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const map: Record<string, RoleTab> = {
        "1": "company",
        "2": "customer",
        "3": "employee",
        "4": "auditor",
      };
      const next = map[e.key];
      if (next) setTab(next);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [passkeyOpen, commandOpen]);

  const runAction = async (
    label: string,
    fn: (onProgress: (step: string) => void) => Promise<{
      title: string;
      detail?: string;
      txHash?: string;
      meta?: string;
    }>,
  ) => {
    setBusy(true);
    const toastId = toast.loading(label, {
      description: "Preparing Protocol 30 transaction…",
    });
    try {
      const res = await fn((step) => {
        toast.loading(label, { id: toastId, description: step });
      });
      await refresh(undefined, { silent: true });
      const description = [res.detail, res.meta].filter(Boolean).join(" · ");
      toast.success(res.title, {
        id: toastId,
        description: description || undefined,
        duration: 6500,
        action: res.txHash
          ? {
              label: "Explorer",
              onClick: () =>
                window.open(`${STELLAR_TESTNET.explorerBaseUrl}/tx/${res.txHash}`, "_blank", "noopener"),
            }
          : undefined,
      });
    } catch (err) {
      toast.error(`${label} failed`, {
        id: toastId,
        description: String((err as Error)?.message ?? err),
        duration: 7000,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvoice = async (p: {
    invoiceId: number;
    amountUsdc: string;
    dueDays: number;
    memo: string;
  }) => {
    await runAction(`Issuing CAP-84 invoice #${p.invoiceId}`, async () => {
      const res = await vireRuntime.createInvoice(p);
      return {
        title: `Issued invoice #${p.invoiceId} for $${p.amountUsdc} vUSDC`,
        detail: `Muxed address ${res.muxedAddress.slice(0, 10)}…${res.muxedAddress.slice(-6)}`,
        txHash: res.hash,
      };
    });
  };

  const handlePayInvoice = async (p: {
    invoiceId: bigint;
    amountUsdc: string;
    rail: "raw_sac" | "hosted";
  }) => {
    await runAction(
      `Paying invoice #${p.invoiceId.toString()} (${p.rail === "raw_sac" ? "raw W-SAC" : "hosted vault"})`,
      async () => {
        const res = await vireRuntime.payInvoice(p);
        return {
          title: `Settled $${p.amountUsdc} to W_${p.invoiceId.toString()}`,
          detail:
            p.rail === "raw_sac"
              ? "Direct SAC transfer routed straight into single vault"
              : "Hosted vault payment verified with expiry & cap guards",
          txHash: res.hash,
          meta: res.cpuInsns ? `${(res.cpuInsns / 1e6).toFixed(2)}M CPU` : undefined,
        };
      },
    );
  };

  const handleShield = async (p: { amountUsdc: string; invoiceIds: bigint[] }) => {
    await runAction(`Shielding $${p.amountUsdc} to confidential payroll`, async (onProgress) => {
      const { shieldRes } = await vireRuntime.shieldToPayroll({ ...p, onProgress });
      return {
        title: `Shielded $${p.amountUsdc} vUSDC to confidential pool`,
        detail: "Proofless homomorphic deposit merged into payroll balance",
        txHash: shieldRes.hash,
        meta: shieldRes.cpuInsns ? `${(shieldRes.cpuInsns / 1e6).toFixed(2)}M CPU` : undefined,
      };
    });
  };

  const handlePayEmployee = async (p: { employeeIndex: number; amountUsdc: string }) => {
    const targetName = snapshot?.employees[p.employeeIndex]?.name ?? "team member";
    await runAction(`Proving private payout to ${targetName}`, async (onProgress) => {
      const res = await vireRuntime.sendConfidentialPayout({ ...p, onProgress });
      return {
        title: `Paid ${targetName} privately ($${p.amountUsdc} hidden on-chain)`,
        detail: `UltraHonk proved in ${(res.proveMs / 1000).toFixed(2)}s`,
        txHash: res.hash,
        meta: res.cpuInsns ? `${(res.cpuInsns / 1e6).toFixed(2)}M CPU` : undefined,
      };
    });
  };

  const handleWithdrawEmployee = async (p: { employeeIndex: number; amountUsdc: string }) => {
    const targetName = snapshot?.employees[p.employeeIndex]?.name ?? "employee";
    await runAction(`Unshielding $${p.amountUsdc} for ${targetName}`, async (onProgress) => {
      const res = await vireRuntime.withdrawEmployeeConfidential({ ...p, onProgress });
      return {
        title: `Unshielded $${p.amountUsdc} vUSDC to public wallet`,
        detail: `UltraHonk proved in ${(res.proveMs / 1000).toFixed(2)}s`,
        txHash: res.hash,
        meta: res.cpuInsns ? `${(res.cpuInsns / 1e6).toFixed(2)}M CPU` : undefined,
      };
    });
  };

  const handleGenerateProofOfIncome = async (p: {
    employeeIndex: number;
    event: TransferEvent;
  }): Promise<ProofOfIncomeArtifact> => {
    setBusy(true);
    const toastId = toast.loading("Generating ZK Proof of Income", {
      description: "Running Noir disclose_recipient UltraHonk in browser WASM…",
    });
    try {
      const out = await vireRuntime.generateProofOfIncome({
        ...p,
        onProgress: (step) =>
          toast.loading("Generating ZK Proof of Income", { id: toastId, description: step }),
      });
      const bytes = Math.floor(out.bundle.proof.replace(/^0x/, "").length / 2);
      toast.success(`ZK Proof of Income ready for ${out.employeeName}`, {
        id: toastId,
        description: `Proved in ${(out.proveMs / 1000).toFixed(2)}s · ${bytes.toLocaleString()} bytes`,
        duration: 5000,
      });
      return out;
    } catch (err) {
      toast.error("Proof of Income generation failed", {
        id: toastId,
        description: String((err as Error)?.message ?? err),
      });
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (!snapshot) return;
    const csv = exportAuditCsv(snapshot.report, snapshot.addressLabels);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vire-reconciliation-ledger-${snapshot.latestLedger}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported reconciled ledger CSV");
  };

  const auditorUnlocked = Boolean(snapshot?.report.totals.auditorUnlocked);

  const navItems: Array<{
    id: RoleTab;
    label: string;
    shortcut: string;
    icon: React.ReactNode;
    meta?: React.ReactNode;
  }> = [
    {
      id: "company",
      label: "Treasury",
      shortcut: "1",
      icon: <Buildings size={15} weight={tab === "company" ? "fill" : "regular"} />,
      meta: snapshot ? (
        <span className="font-mono text-[10.5px] text-[#7A7974]">{snapshot.invoices.length}</span>
      ) : null,
    },
    {
      id: "customer",
      label: "Customer Checkout",
      shortcut: "2",
      icon: <Receipt size={15} weight={tab === "customer" ? "fill" : "regular"} />,
    },
    {
      id: "employee",
      label: "Employee Portal",
      shortcut: "3",
      icon: <UserCircle size={15} weight={tab === "employee" ? "fill" : "regular"} />,
      meta: snapshot ? (
        <span className="font-mono text-[10.5px] text-[#7A7974]">{snapshot.employees.length}</span>
      ) : null,
    },
    {
      id: "auditor",
      label: "Auditor X-Ray",
      shortcut: "4",
      icon: <Eye size={15} weight={tab === "auditor" ? "fill" : "regular"} />,
      meta: (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            auditorUnlocked ? "bg-[#0E6F4E]" : "bg-[#B42318]/70",
          )}
        />
      ),
    },
  ];

  return (
    <div className="relative min-h-dvh bg-[#F1F0EB] text-[#141413]">
      <div className="vire-grain" aria-hidden="true" />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-[8px] focus:bg-[#141413] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      <Toaster
        position="bottom-right"
        closeButton
        toastOptions={{
          style: {
            fontFamily: "var(--font-sans)",
            background: "#FFFFFF",
            color: "#141413",
            border: "1px solid rgba(20, 20, 19, 0.09)",
            borderRadius: "10px",
            boxShadow:
              "0 8px 24px -4px rgba(20, 20, 19, 0.12), 0 2px 6px -1px rgba(20, 20, 19, 0.04)",
          },
        }}
      />

      {/* Mobile Top Bar (< lg) */}
      <header className="sticky top-0 z-30 border-b border-[#141413]/[0.07] bg-[#F1F0EB]/90 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <VireMark />
            <span className="text-[15px] font-semibold tracking-[-0.025em]">Vire</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7A7974]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#0E6F4E]" />
              Protocol 30
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command menu"
              className="px-2"
            >
              <MagnifyingGlass size={15} weight="bold" />
            </Button>
            <Button
              type="button"
              variant={connectedPasskey ? "secondary" : "default"}
              size="sm"
              onClick={() => setPasskeyOpen(true)}
            >
              <Fingerprint size={14} weight="bold" />
              <span>Passkey</span>
            </Button>
          </div>
        </div>
        <div className="mt-2.5">
          <SegmentedControl
            ariaLabel="Workspace perspective"
            options={MOBILE_TABS}
            value={tab}
            onChange={setTab}
            className="w-full"
          />
        </div>
      </header>

      {/* Desktop Inset Workspace Frame (Linear × Mercury × shadcn inset shell) */}
      <div className="mx-auto flex min-h-dvh max-w-[1440px] flex-col lg:flex-row lg:p-2.5 lg:gap-2.5">
        {/* Left Architectural Workspace Rail (sticky full-height like Linear / Mercury) */}
        <aside className="hidden w-[236px] shrink-0 flex-col justify-between px-2 py-2.5 lg:sticky lg:top-2.5 lg:flex lg:h-[calc(100dvh-20px)]">
          <div className="space-y-5">
            {/* Brand + Entity Switcher Header */}
            <div className="flex items-center justify-between px-2">
              <div className="flex items-center gap-2.5">
                <VireMark />
                <div className="leading-tight">
                  <p className="text-[14.5px] font-semibold tracking-[-0.025em] text-[#141413]">
                    Vire
                  </p>
                  <p className="text-[11px] text-[#7A7974]">Meridian Labs</p>
                </div>
              </div>
              <span
                title="Live Stellar Protocol 30 Testnet"
                className="inline-flex items-center gap-1 rounded-[6px] bg-white/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#52514D] shadow-[inset_0_0_0_1px_rgba(20,20,19,0.06)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#0E6F4E]" />
                P30
              </span>
            </div>

            {/* Global ⌘K Command Trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="vire-press flex w-full cursor-pointer items-center justify-between rounded-[8px] bg-white/75 px-2.5 py-2 text-xs text-[#7A7974] shadow-[0_0_0_1px_rgba(20,20,19,0.07),0_1px_2px_rgba(20,20,19,0.02)] hover:bg-white hover:text-[#141413]"
            >
              <span className="inline-flex items-center gap-2">
                <MagnifyingGlass size={13} weight="bold" />
                <span>Jump or search…</span>
              </span>
              <kbd className="rounded bg-[#F1F0EB] px-1.5 py-0.5 font-mono text-[10px] text-[#52514D]">
                ⌘K
              </kbd>
            </button>

            {/* Primary Perspective Navigation */}
            <nav aria-label="Workspace navigation" className="space-y-1">
              <p className="px-2.5 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.07em] text-[#8A8983]">
                Workspace
              </p>
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "vire-press group flex w-full cursor-pointer items-center justify-between rounded-[8px] px-2.5 py-2 text-[13px] font-medium",
                      active
                        ? "bg-white text-[#141413] shadow-[0_0_0_1px_rgba(20,20,19,0.07),0_1px_3px_rgba(20,20,19,0.04)]"
                        : "text-[#52514D] hover:bg-[#141413]/[0.045] hover:text-[#141413]",
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className={active ? "text-[#141413]" : "text-[#7A7974] group-hover:text-[#141413]"}>
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center justify-end">
                      {item.meta && (
                        <span className="inline-flex items-center group-hover:hidden">
                          {item.meta}
                        </span>
                      )}
                      <kbd
                        className={cn(
                          "hidden rounded bg-[#EFECE6] px-1.5 py-px font-mono text-[10px] text-[#52514D] group-hover:inline-flex",
                          !item.meta && "opacity-0 group-hover:opacity-100",
                        )}
                      >
                        {item.shortcut}
                      </kbd>
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Integrated Trust Architecture & Protocol 30 Telemetry */}
            <div className="space-y-2 border-t border-[#141413]/[0.07] pt-4">
              <p className="px-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.07em] text-[#8A8983]">
                Protocol 30 Infra
              </p>
              <div className="space-y-2 rounded-[10px] bg-white/55 p-3 text-[11px] shadow-[inset_0_0_0_1px_rgba(20,20,19,0.06)]">
                {snapshot ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#7A7974]">Vault</span>
                      <CopyChip
                        value={snapshot.deployment.contracts.vault}
                        display={`${snapshot.deployment.contracts.vault.slice(0, 5)}…${snapshot.deployment.contracts.vault.slice(-4)}`}
                        explorerKind="contract"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#7A7974]">Token</span>
                      <CopyChip
                        value={snapshot.deployment.contracts.confidentialToken}
                        display={`${snapshot.deployment.contracts.confidentialToken.slice(0, 5)}…${snapshot.deployment.contracts.confidentialToken.slice(-4)}`}
                        explorerKind="contract"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-[#141413]/[0.06] pt-2 font-mono text-[10.5px]">
                      <span className="text-[#7A7974]">Ledger</span>
                      <span className="tabular-nums text-[#141413]">#{snapshot.latestLedger}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                      <span className="text-[#7A7974]">Prover</span>
                      <span className={proverCaps.crossOriginIsolated ? "text-[#0E6F4E]" : "text-[#7A7974]"}>
                        {proverCaps.crossOriginIsolated ? `WASM · ${proverCaps.threads}T` : "WASM · 1T"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                      <span className="text-[#7A7974]">Relay</span>
                      <span className="text-[#52514D]">
                        {snapshot.submissionMode === "relayer" ? "OZ Channels" : "Direct RPC"}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <div className="vire-skeleton h-3 w-full rounded" />
                    <div className="vire-skeleton h-3 w-4/5 rounded" />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Rail Controls: Passkey Smart Account + Sync */}
          <div className="space-y-2 pt-4">
            <button
              type="button"
              onClick={() => setPasskeyOpen(true)}
              className="vire-press flex w-full cursor-pointer items-center justify-between rounded-[9px] bg-[#141413] px-3 py-2.5 text-left text-xs text-[#F8F8F6] shadow-[0_1px_3px_rgba(20,20,19,0.2)] hover:bg-[#262623]"
            >
              <span className="flex items-center gap-2 font-medium">
                <Fingerprint
                  size={15}
                  weight="bold"
                  className={connectedPasskey ? "text-[#34D399]" : "text-[#F8F8F6]"}
                />
                <span>{connectedPasskey ? "Passkey active" : "Passkey wallet"}</span>
              </span>
              <LockSimple size={12} weight="bold" className="text-[#8A8983]" />
            </button>

            <button
              type="button"
              disabled={loading || syncing || busy}
              onClick={() => void refresh()}
              className="vire-press flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[11.5px] font-medium text-[#7A7974] hover:bg-[#141413]/[0.045] hover:text-[#141413] disabled:opacity-40"
            >
              <ArrowsClockwise
                size={13}
                weight="bold"
                className={syncing || loading ? "vire-spin-fast text-[#141413]" : undefined}
              />
              <span>{syncing ? "Syncing events…" : "Re-sync Testnet RPC"}</span>
            </button>
          </div>
        </aside>

        {/* Elevated Floating Inset Main Workspace Canvas */}
        <main
          id="main-content"
          className="vire-inset-canvas flex flex-1 flex-col lg:rounded-[16px]"
        >
          <div className="mx-auto w-full max-w-[1060px] flex-1 px-5 pb-14 pt-8 sm:px-8 lg:px-10 lg:pt-9">
            {loading || !snapshot ? (
              <WorkspaceSkeleton />
            ) : (
              <>
                {tab === "company" && (
                  <CompanyView
                    snapshot={snapshot}
                    busy={busy}
                    inspectedInvoice={inspectedInvoice}
                    onInspectInvoice={setInspectedInvoice}
                    onOpenAuditor={() => setTab("auditor")}
                    onCreateInvoice={handleCreateInvoice}
                    onShield={handleShield}
                    onPayEmployee={handlePayEmployee}
                  />
                )}
                {tab === "customer" && (
                  <CustomerView snapshot={snapshot} busy={busy} onPayInvoice={handlePayInvoice} />
                )}
                {tab === "employee" && (
                  <EmployeeView
                    snapshot={snapshot}
                    busy={busy}
                    onWithdraw={handleWithdrawEmployee}
                    onGenerateProofOfIncome={handleGenerateProofOfIncome}
                    onVerifyProofOfIncome={(artifact) => vireRuntime.verifyProofOfIncome(artifact)}
                  />
                )}
                {tab === "auditor" && (
                  <AuditorView
                    snapshot={snapshot}
                    auditorKeyInput={auditorKey}
                    onApplyAuditorKey={async (hex) => {
                      setAuditorKey(hex);
                      await refresh(hex);
                    }}
                    onClearAuditorKey={async () => {
                      setAuditorKey("");
                      await refresh("");
                    }}
                  />
                )}
              </>
            )}
          </div>

          {/* Quiet Inset Canvas Footer */}
          <footer className="border-t border-[#141413]/[0.06] px-5 py-4 text-[11px] text-[#8A8983] sm:px-8 lg:px-10">
            <div className="mx-auto flex max-w-[1060px] flex-wrap items-center justify-between gap-3">
              <span>
                Vire · Confidential Business Treasury & CAP-84 Muxed Invoicing on Stellar Protocol 30
              </span>
              <span className="font-mono">
                Zero backend DB · Client-side Noir UltraHonk · WASM Isolation:{" "}
                <span className={proverCaps.crossOriginIsolated ? "text-[#0E6F4E]" : undefined}>
                  {proverCaps.crossOriginIsolated ? `ON (${proverCaps.threads} threads)` : "OFF"}
                </span>
              </span>
            </div>
          </footer>
        </main>
      </div>

      {/* Zero-Latency ⌘K Command Palette */}
      <CommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        snapshot={snapshot}
        auditorUnlocked={auditorUnlocked}
        onNavigate={(next) => setTab(next)}
        onToggleAuditor={() => {
          setTab("auditor");
          if (auditorUnlocked) {
            setAuditorKey("");
            void refresh("");
          } else if (snapshot) {
            const k = snapshot.deployment.sandbox.auditor.viewKeyHex;
            setAuditorKey(k);
            void refresh(k);
          }
        }}
        onOpenPasskey={() => setPasskeyOpen(true)}
        onExportCsv={handleExportCsv}
        onSync={() => void refresh()}
        onInspectInvoice={(inv) => {
          setTab("company");
          setInspectedInvoice(inv);
        }}
      />

      {/* Accessible Centered Radix Passkey Dialog */}
      <PasskeyModal
        open={passkeyOpen}
        onClose={() => setPasskeyOpen(false)}
        connectedWallet={connectedPasskey}
        onConnected={(w) => {
          setConnectedPasskey(w);
          toast.success("Passkey Smart Account connected", {
            description: `Contract ${w.contractId.slice(0, 8)}…${w.contractId.slice(-6)}`,
          });
        }}
        onDisconnect={() => {
          setConnectedPasskey(null);
          toast("Switched back to guided Testnet sandbox");
        }}
      />
    </div>
  );
}
