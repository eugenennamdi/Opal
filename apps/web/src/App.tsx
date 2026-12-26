import React, { useCallback, useEffect, useRef, useState } from "react";
import { Toaster, toast } from "sonner";
import {
  ArrowsClockwise,
  Buildings,
  Code,
  Eye,
  MagnifyingGlass,
  Receipt,
  UserCircle,
} from "@phosphor-icons/react";
import {
  STELLAR_TESTNET,
  TESTNET_DEPLOYMENT,
  exportAuditCsv,
  type TransferEvent,
} from "@opal/sdk";
import {
  opalRuntime,
  type InvoiceRecord,
  type ProofOfIncomeArtifact,
  type WorkspaceSnapshot,
} from "./lib/opal-runtime";
import { getBrowserProverCapabilities } from "./lib/prover";
import {
  Button,
  CopyChip,
  OpalMark,
  SegmentedControl,
  WorkspaceSkeleton,
  type SegmentOption,
} from "./components/ui/primitives";
import { LandingView } from "./components/LandingView";
import { CommandMenu } from "./components/CommandMenu";
import { CompanyView } from "./components/CompanyView";
import { CustomerView } from "./components/CustomerView";
import { EmployeeView } from "./components/EmployeeView";
import { AuditorView } from "./components/AuditorView";
import { cn } from "./lib/utils";

type RoleTab = "company" | "customer" | "employee" | "auditor";
type AppSurface = "landing" | "workspace";

const MOBILE_TABS: readonly SegmentOption<RoleTab>[] = [
  { id: "company", label: "Overview" },
  { id: "customer", label: "Invoices" },
  { id: "employee", label: "Payroll" },
  { id: "auditor", label: "Auditor" },
];

function readInitialRoute(): { view: AppSurface; tab: RoleTab } {
  if (typeof window === "undefined") return { view: "landing", tab: "company" };
  const hash = window.location.hash.replace(/^#\/?/, "");
  if (!hash) return { view: "landing", tab: "company" };
  if (hash === "invoices" || hash === "customer") return { view: "workspace", tab: "customer" };
  if (hash === "payroll" || hash === "employee") return { view: "workspace", tab: "employee" };
  if (hash === "accountant" || hash === "auditor") return { view: "workspace", tab: "auditor" };
  return { view: "workspace", tab: "company" };
}

function hashForTab(tab: RoleTab): string {
  if (tab === "customer") return "#/invoices";
  if (tab === "employee") return "#/payroll";
  if (tab === "auditor") return "#/auditor";
  return "#/overview";
}

export function App() {
  const initial = readInitialRoute();
  const [surface, setSurface] = useState<AppSurface>(initial.view);
  const [tab, setTab] = useState<RoleTab>(initial.tab);
  const [inspectorMode, setInspectorMode] = useState(false);

  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [auditorKey, setAuditorKey] = useState("");
  const auditorKeyRef = useRef("");
  const refreshSeqRef = useRef(0);
  const actionLockRef = useRef(false);
  const snapshotRef = useRef<WorkspaceSnapshot | null>(null);
  snapshotRef.current = snapshot;
  const [commandOpen, setCommandOpen] = useState(false);
  const [inspectedInvoice, setInspectedInvoice] = useState<InvoiceRecord | null>(null);
  const [dockRequest, setDockRequest] = useState<{
    tab: "pay" | "shield" | "invoice";
    seq: number;
  } | null>(null);

  const proverCaps = getBrowserProverCapabilities();

  const navigateWorkspace = useCallback(
    (nextTab: RoleTab = "company", opts?: { inspector?: boolean }) => {
      setSurface("workspace");
      setTab(nextTab);
      if (opts?.inspector !== undefined) setInspectorMode(opts.inspector);
      const targetHash = hashForTab(nextTab);
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, "", targetHash);
      }
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    },
    [],
  );

  const navigateLanding = useCallback(() => {
    setSurface("landing");
    if (window.location.hash) {
      window.history.pushState(null, "", window.location.pathname);
    }
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onRouteChange = () => {
      const next = readInitialRoute();
      setSurface(next.view);
      setTab(next.tab);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
    window.addEventListener("popstate", onRouteChange);
    window.addEventListener("hashchange", onRouteChange);
    return () => {
      window.removeEventListener("popstate", onRouteChange);
      window.removeEventListener("hashchange", onRouteChange);
    };
  }, []);

  const refresh = useCallback(
    async (keyOverride?: string, opts?: { silent?: boolean; rethrow?: boolean }) => {
      const effectiveKey = keyOverride !== undefined ? keyOverride : auditorKeyRef.current;
      const seq = ++refreshSeqRef.current;
      if (snapshotRef.current) {
        setSyncing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);
      try {
        const next = await opalRuntime.loadWorkspace(effectiveKey || undefined);
        // Drop stale out-of-order responses if a newer refresh or auditor-key toggle happened
        if (seq !== refreshSeqRef.current) return;
        setSnapshot(next);
      } catch (err) {
        if (seq !== refreshSeqRef.current) return;
        const message = String((err as Error)?.message ?? err);
        if (!snapshotRef.current) setLoadError(message);
        if (!opts?.silent) {
          toast.error("Could not refresh Stellar balances", {
            description: message,
          });
        }
        if (opts?.rethrow) throw err;
      } finally {
        if (seq === refreshSeqRef.current) {
          setLoading(false);
          setSyncing(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void refresh("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts inside workspace: Cmd/Ctrl+K and 1-4
  useEffect(() => {
    if (surface !== "workspace") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || commandOpen) return;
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
      if (next) navigateWorkspace(next);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [surface, commandOpen, navigateWorkspace]);

  const runAction = async (
    label: string,
    fn: (onProgress: (step: string) => void) => Promise<{
      title: string;
      detail?: string;
      txHash?: string;
      meta?: string;
    }>,
  ) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusy(true);
    const toastId = toast.loading(label, {
      description: "Submitting on Stellar Testnet…",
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
              label: "Verify on Stellar",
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
      actionLockRef.current = false;
      setBusy(false);
    }
  };

  const handleCreateInvoice = async (p: {
    invoiceId: number;
    amountUsdc: string;
    dueDays: number;
    memo: string;
  }) => {
    await runAction(`Creating invoice #${p.invoiceId}`, async () => {
      const res = await opalRuntime.createInvoice(p);
      return {
        title: `Invoice #${p.invoiceId} created for $${p.amountUsdc}`,
        detail: `Unique client deposit address ${res.muxedAddress.slice(0, 8)}…${res.muxedAddress.slice(-6)}`,
        txHash: res.hash,
        meta: res.mode === "relayer" ? "Gasless via OZ Relayer" : undefined,
      };
    });
  };

  const handleCancelInvoice = async (invoiceId: bigint) => {
    await runAction(`Cancelling invoice #${invoiceId.toString()}`, async (onProgress) => {
      const res = await opalRuntime.cancelInvoice({ invoiceId, onProgress });
      return {
        title: `Invoice #${invoiceId.toString()} cancelled`,
        detail: "Hosted checkout disabled on OpalTreasuryVault",
        txHash: res.hash,
        meta: res.mode === "relayer" ? "Gasless via OZ Relayer" : undefined,
      };
    });
  };

  const handlePayInvoice = async (p: {
    invoiceId: bigint;
    amountUsdc: string;
    rail: "raw_sac" | "hosted";
  }) => {
    await runAction(`Paying invoice #${p.invoiceId.toString()}`, async () => {
      const res = await opalRuntime.payInvoice(p);
      return {
        title: `Paid $${p.amountUsdc} toward invoice #${p.invoiceId.toString()}`,
        detail:
          p.rail === "raw_sac"
            ? "Settled directly into Opal Treasury"
            : "Settled via hosted invoice checkout",
        txHash: res.hash,
        meta: res.mode === "relayer" ? "Gasless via OZ Relayer" : undefined,
      };
    });
  };

  const handleShield = async (p: { amountUsdc: string; invoiceIds: bigint[] }) => {
    await runAction(`Moving $${p.amountUsdc} to private payroll`, async (onProgress) => {
      const { shieldRes } = await opalRuntime.shieldToPayroll({ ...p, onProgress });
      return {
        title: `Moved $${p.amountUsdc} into Private Payroll`,
        detail: "Funds are ready for confidential team payouts",
        txHash: shieldRes.hash,
        meta: shieldRes.mode === "relayer" ? "Gasless via OZ Relayer" : undefined,
      };
    });
  };

  const handlePayEmployee = async (p: { employeeIndex: number; amountUsdc: string }) => {
    const targetName = snapshot?.employees[p.employeeIndex]?.name ?? "team member";
    await runAction(`Sending private payout to ${targetName}`, async (onProgress) => {
      const res = await opalRuntime.sendConfidentialPayout({ ...p, onProgress });
      return {
        title: `Paid ${targetName} privately ($${p.amountUsdc})`,
        detail: `Verified privately in ${(res.proveMs / 1000).toFixed(1)}s · Amount opaque on public ledger`,
        txHash: res.hash,
        meta: res.mode === "relayer" ? "Gasless via OZ Relayer" : undefined,
      };
    });
  };

  const handleWithdrawEmployee = async (p: { employeeIndex: number; amountUsdc: string }) => {
    const targetName = snapshot?.employees[p.employeeIndex]?.name ?? "employee";
    await runAction(`Cashing out $${p.amountUsdc} for ${targetName}`, async (onProgress) => {
      const res = await opalRuntime.withdrawEmployeeConfidential({ ...p, onProgress });
      return {
        title: `Moved $${p.amountUsdc} to ${targetName}'s public wallet`,
        detail: "Remaining private balance stays hidden",
        txHash: res.hash,
        meta: res.mode === "relayer" ? "Gasless via OZ Relayer" : undefined,
      };
    });
  };

  const handleGenerateProofOfIncome = async (p: {
    employeeIndex: number;
    event: TransferEvent;
  }): Promise<ProofOfIncomeArtifact> => {
    if (actionLockRef.current) {
      throw new Error("Another transaction or proof is already in progress.");
    }
    actionLockRef.current = true;
    setBusy(true);
    const toastId = toast.loading("Creating Proof of Income", {
      description: "Generating cryptographic proof in your browser…",
    });
    try {
      const out = await opalRuntime.generateProofOfIncome({
        ...p,
        onProgress: (step) =>
          toast.loading("Creating Proof of Income", { id: toastId, description: step }),
      });
      toast.success(`Proof of Income ready for ${out.employeeName}`, {
        id: toastId,
        description: `Generated in ${(out.proveMs / 1000).toFixed(1)}s · Click Verify to confirm as a bank or landlord`,
        duration: 4200,
      });
      return out;
    } catch (err) {
      toast.error("Could not generate Proof of Income", {
        id: toastId,
        description: String((err as Error)?.message ?? err),
      });
      throw err;
    } finally {
      actionLockRef.current = false;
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
    a.download = `opal-accounting-ledger-${snapshot.latestLedger}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded reconciled accounting CSV");
  };

  const applyAuditorKeyInstant = useCallback(
    async (nextKey: string) => {
      const current = snapshotRef.current;
      if (current) {
        try {
          const updated = opalRuntime.applyAuditorKey(current, nextKey);
          refreshSeqRef.current += 1; // Invalidate any older in-flight refresh
          auditorKeyRef.current = nextKey;
          setAuditorKey(nextKey);
          setSnapshot(updated);
          return;
        } catch (err) {
          // If an invalid custom key is submitted while already unlocked, revert to locked Public view
          if (nextKey.trim().length > 0 && current.report.totals.auditorUnlocked) {
            const relocked = opalRuntime.applyAuditorKey(current, "");
            refreshSeqRef.current += 1;
            auditorKeyRef.current = "";
            setAuditorKey("");
            setSnapshot(relocked);
          }
          toast.error("Invalid Opal Auditor View Key", {
            description: String((err as Error)?.message ?? err),
          });
          throw err;
        }
      }
      await refresh(nextKey, { rethrow: true });
      auditorKeyRef.current = nextKey;
      setAuditorKey(nextKey);
    },
    [refresh],
  );

  const auditorUnlocked = Boolean(snapshot?.report.totals.auditorUnlocked);

  // Landing Page View (`/`)
  if (surface === "landing") {
    return (
      <>
        <Toaster
          position="bottom-center"
          closeButton
          toastOptions={{
            style: {
              fontFamily: "var(--font-sans)",
              background: "#FFFFFF",
              color: "#0B0D11",
              border: "1px solid rgba(11, 13, 17, 0.09)",
              borderRadius: "11px",
            },
          }}
        />
        <LandingView
          snapshot={snapshot}
          loading={loading}
          auditorUnlocked={auditorUnlocked}
          onToggleAuditorPreview={async (unlock) => {
            if (unlock) {
              const key =
                snapshot?.deployment.sandbox.auditor.viewKeyHex ??
                TESTNET_DEPLOYMENT.sandbox.auditor.viewKeyHex;
              await applyAuditorKeyInstant(key);
            } else {
              await applyAuditorKeyInstant("");
            }
          }}
          onLaunchWorkspace={navigateWorkspace}
        />
      </>
    );
  }

  const openInvoiceCount = snapshot
    ? snapshot.invoices.filter((i) => i.status === "OPEN" || i.status === "PARTIAL").length
    : 0;

  const navItems: Array<{
    id: RoleTab;
    label: string;
    shortcut: string;
    icon: React.ReactNode;
    meta?: React.ReactNode;
  }> = [
    {
      id: "company",
      label: "Overview",
      shortcut: "1",
      icon: <Buildings size={15} weight={tab === "company" ? "fill" : "regular"} />,
    },
    {
      id: "customer",
      label: "Invoices",
      shortcut: "2",
      icon: <Receipt size={15} weight={tab === "customer" ? "fill" : "regular"} />,
      meta:
        openInvoiceCount > 0 ? (
          <span className="rounded-full bg-[#FFFBEB] px-1.5 py-px font-mono text-[10px] font-medium text-[#B45309] shadow-[inset_0_0_0_1px_rgba(180,83,9,0.16)]">
            {openInvoiceCount}
          </span>
        ) : null,
    },
    {
      id: "employee",
      label: "Payroll & Team",
      shortcut: "3",
      icon: <UserCircle size={15} weight={tab === "employee" ? "fill" : "regular"} />,
      meta: snapshot ? (
        <span className="font-mono text-[10.5px] text-[#667085]">{snapshot.employees.length}</span>
      ) : null,
    },
    {
      id: "auditor",
      label: "Auditor View",
      shortcut: "4",
      icon: <Eye size={15} weight={tab === "auditor" ? "fill" : "regular"} />,
      meta: (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            auditorUnlocked ? "bg-[#0A6B63]" : "bg-[#B42318]/75",
          )}
        />
      ),
    },
  ];

  return (
    <div className="relative min-h-[100dvh] bg-[#F2F4F7] text-[#0B0D11]">
      <div className="opal-grain" aria-hidden="true" />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-[9px] focus:bg-[#0B0D11] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      <Toaster
        position="bottom-center"
        closeButton
        toastOptions={{
          style: {
            fontFamily: "var(--font-sans)",
            background: "#FFFFFF",
            color: "#0B0D11",
            border: "1px solid rgba(11, 13, 17, 0.09)",
            borderRadius: "11px",
            boxShadow:
              "0 10px 28px -6px rgba(11, 13, 17, 0.14), 0 2px 6px -1px rgba(11, 13, 17, 0.05)",
          },
        }}
      />

      {/* Mobile Top Bar (< lg) */}
      <header className="sticky top-0 z-30 border-b border-[#0B0D11]/[0.07] bg-[#F2F4F7]/90 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={navigateLanding}
            className="flex cursor-pointer items-center gap-2 text-left"
          >
            <OpalMark />
            <span className="text-[15.5px] font-semibold tracking-[-0.035em]">Opal</span>
            <span className="text-xs text-[#667085]">Treasury</span>
          </button>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loading || syncing || busy}
              onClick={() => void refresh()}
              aria-label="Refresh balances"
              className="px-2"
            >
              <ArrowsClockwise
                size={15}
                weight="bold"
                className={syncing || loading ? "opal-spin-fast" : undefined}
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCommandOpen(true)}
              aria-label="Open quick search"
              className="px-2"
            >
              <MagnifyingGlass size={15} weight="bold" />
            </Button>
            <span
              title="Live on Stellar Protocol 30 Testnet"
              className="inline-flex items-center gap-1.5 rounded-[8px] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475467] shadow-[inset_0_0_0_1px_rgba(11,13,17,0.08)]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#0A6B63]" />
              Testnet
            </span>
          </div>
        </div>
        <div className="mt-2.5">
          <SegmentedControl
            ariaLabel="Workspace sections"
            options={MOBILE_TABS}
            value={tab}
            onChange={(next) => navigateWorkspace(next)}
            className="w-full"
          />
        </div>
      </header>

      {/* Desktop Inset Workspace Frame */}
      <div className="mx-auto flex min-h-[100dvh] max-w-[1440px] flex-col lg:flex-row lg:gap-2.5 lg:p-2.5">
        {/* Left Sticky Workspace Rail */}
        <aside className="hidden w-[238px] shrink-0 flex-col justify-between px-2 py-2.5 lg:sticky lg:top-2.5 lg:flex lg:h-[calc(100dvh-20px)]">
          <div className="space-y-5">
            {/* Brand + Return to Landing */}
            <div className="flex items-center justify-between px-2">
              <button
                type="button"
                onClick={navigateLanding}
                title="Back to Opal product overview"
                className="flex cursor-pointer items-center gap-2.5 text-left transition-opacity hover:opacity-80"
              >
                <OpalMark />
                <div className="leading-tight">
                  <p className="text-[15px] font-semibold tracking-[-0.035em] text-[#0B0D11]">
                    Opal
                  </p>
                  <p className="text-[11px] text-[#667085]">Opal Treasury</p>
                </div>
              </button>
              <span
                title="Live on Stellar Testnet"
                className="inline-flex items-center gap-1 rounded-[7px] bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-[#475467] shadow-[inset_0_0_0_1px_rgba(11,13,17,0.06)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#0A6B63]" />
                Live
              </span>
            </div>

            {/* Global ⌘K Quick Search */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="opal-press flex w-full cursor-pointer items-center justify-between rounded-[9px] bg-white/80 px-2.5 py-2 text-xs text-[#667085] shadow-[0_0_0_1px_rgba(11,13,17,0.07),0_1px_2px_rgba(11,13,17,0.025)] hover:bg-white hover:text-[#0B0D11]"
            >
              <span className="inline-flex items-center gap-2">
                <MagnifyingGlass size={13} weight="bold" />
                <span>Search…</span>
              </span>
              <kbd className="rounded bg-[#F2F4F7] px-1.5 py-0.5 font-mono text-[10px] text-[#475467]">
                ⌘K
              </kbd>
            </button>

            {/* Primary Plain-English Navigation */}
            <nav aria-label="Workspace navigation" className="space-y-1">
              <p className="px-2.5 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.07em] text-[#667085]">
                Workspace
              </p>
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateWorkspace(item.id)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "opal-press group flex w-full cursor-pointer items-center justify-between rounded-[9px] px-2.5 py-2 text-[13px] font-medium",
                      active
                        ? "bg-white text-[#0B0D11] shadow-[0_0_0_1px_rgba(11,13,17,0.07),0_1px_3px_rgba(11,13,17,0.05)]"
                        : "text-[#475467] hover:bg-[#0B0D11]/[0.045] hover:text-[#0B0D11]",
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={
                          active ? "text-[#0B0D11]" : "text-[#667085] group-hover:text-[#0B0D11]"
                        }
                      >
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
                          "hidden rounded-[4px] border border-[#0B0D11]/12 bg-white px-1.5 py-px font-mono text-[10px] text-[#475467] shadow-[0_1px_0_rgba(11,13,17,0.06)] group-hover:inline-flex",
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

            {/* Technical Judge Switch: Protocol 30 / Proof Inspector */}
            <div className="space-y-2 border-t border-[#0B0D11]/[0.07] pt-4">
              <button
                type="button"
                role="switch"
                aria-checked={inspectorMode}
                onClick={() => setInspectorMode((v) => !v)}
                className="opal-press flex w-full cursor-pointer items-center justify-between rounded-[9px] px-2.5 py-2 text-left text-xs font-medium text-[#475467] hover:bg-[#0B0D11]/[0.045] hover:text-[#0B0D11]"
              >
                <span className="inline-flex items-center gap-2">
                  <Code
                    size={14}
                    weight="bold"
                    className={inspectorMode ? "text-[#0A6B63]" : "text-[#667085]"}
                  />
                  <span>Protocol 30 Inspector</span>
                </span>
                <span
                  className={cn(
                    "inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors duration-150",
                    inspectorMode ? "bg-[#0A6B63]" : "bg-[#CBD5E1]",
                  )}
                >
                  <span
                    className={cn(
                      "h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-150 ease-out",
                      inspectorMode ? "translate-x-3" : "translate-x-0",
                    )}
                  />
                </span>
              </button>

              {inspectorMode && (
                <div className="opal-enter space-y-2 rounded-[11px] bg-white/80 p-3 text-[11px] shadow-[inset_0_0_0_1px_rgba(11,13,17,0.07)]">
                  {snapshot ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#667085]">Vault</span>
                        <CopyChip
                          value={snapshot.deployment.contracts.vault}
                          display={`${snapshot.deployment.contracts.vault.slice(0, 5)}…${snapshot.deployment.contracts.vault.slice(-4)}`}
                          explorerKind="contract"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#667085]">oUSDC</span>
                        <CopyChip
                          value={snapshot.deployment.contracts.underlyingSac}
                          display={`${snapshot.deployment.contracts.underlyingSac.slice(0, 5)}…${snapshot.deployment.contracts.underlyingSac.slice(-4)}`}
                          explorerKind="contract"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#667085]">Token</span>
                        <CopyChip
                          value={snapshot.deployment.contracts.confidentialToken}
                          display={`${snapshot.deployment.contracts.confidentialToken.slice(0, 5)}…${snapshot.deployment.contracts.confidentialToken.slice(-4)}`}
                          explorerKind="contract"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#667085]">Allowlist</span>
                        <CopyChip
                          value={snapshot.deployment.contracts.allowlist}
                          display={`${snapshot.deployment.contracts.allowlist.slice(0, 5)}…${snapshot.deployment.contracts.allowlist.slice(-4)}`}
                          explorerKind="contract"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#667085]">
                          Auditor #{snapshot.deployment.auditorId}
                        </span>
                        <CopyChip
                          value={snapshot.deployment.contracts.auditor}
                          display={`${snapshot.deployment.contracts.auditor.slice(0, 5)}…${snapshot.deployment.contracts.auditor.slice(-4)}`}
                          explorerKind="contract"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-[#0B0D11]/[0.06] pt-2 font-mono text-[10.5px]">
                        <span className="text-[#667085]">Ledger</span>
                        <span className="tabular-nums text-[#0B0D11]">#{snapshot.latestLedger}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                        <span className="text-[#667085]">Prover</span>
                        <span
                          className={
                            proverCaps.crossOriginIsolated ? "text-[#0A6B63]" : "text-[#667085]"
                          }
                        >
                          {proverCaps.crossOriginIsolated
                            ? `WASM · ${proverCaps.threads}T`
                            : "WASM · 1T"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                        <span className="text-[#667085]">Relay</span>
                        <span className="text-[#475467]">
                          {snapshot.submissionMode === "relayer" ? "OZ Channels" : "Direct RPC"}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="opal-skeleton h-3 w-full rounded" />
                      <div className="opal-skeleton h-3 w-4/5 rounded" />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Rail Controls */}
          <div className="space-y-2 pt-4">
            <div className="rounded-[10px] bg-white/80 px-3 py-2.5 text-[11.5px] shadow-[inset_0_0_0_1px_rgba(11,13,17,0.07)]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[#0B0D11]">Interactive Sandbox</span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#0A6B63]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0A6B63]" />
                  P30 Testnet
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#667085]">
                Pre-funded accounts running real browser Noir UltraHonk proofs.
              </p>
            </div>

            <button
              type="button"
              disabled={loading || syncing || busy}
              onClick={() => void refresh()}
              className="opal-press flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[9px] bg-white px-3 py-2 text-xs font-medium text-[#0B0D11] shadow-[0_0_0_1px_rgba(11,13,17,0.08),0_1px_2px_rgba(11,13,17,0.03)] hover:bg-[#F7F9FB] disabled:opacity-40"
            >
              <ArrowsClockwise
                size={13}
                weight="bold"
                className={syncing || loading ? "opal-spin-fast text-[#0B0D11]" : undefined}
              />
              <span>{syncing ? "Refreshing…" : "Refresh balances"}</span>
            </button>
          </div>
        </aside>

        {/* Elevated Floating Inset Main Workspace Canvas */}
        <main
          id="main-content"
          className="opal-inset-canvas flex flex-1 flex-col lg:rounded-[16px]"
        >
          <div className="mx-auto w-full max-w-[1060px] flex-1 px-5 pb-14 pt-8 sm:px-8 lg:px-10 lg:pt-9">
            {loading ? (
              <WorkspaceSkeleton />
            ) : !snapshot ? (
              <div className="opal-surface mx-auto mt-12 max-w-md p-6 text-center">
                <p className="text-sm font-semibold text-[#0B0D11]">
                  Could not connect to Stellar Protocol 30 Testnet
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
                  {loadError ?? "Soroban RPC did not return live vault state."}
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="mt-4"
                  onClick={() => void refresh()}
                >
                  <ArrowsClockwise size={13} weight="bold" />
                  Retry connection
                </Button>
              </div>
            ) : (
              <>
                {tab === "company" && (
                  <CompanyView
                    snapshot={snapshot}
                    busy={busy}
                    inspectorMode={inspectorMode}
                    inspectedInvoice={inspectedInvoice}
                    dockRequest={dockRequest}
                    onInspectInvoice={setInspectedInvoice}
                    onOpenAuditor={() => navigateWorkspace("auditor")}
                    onOpenInvoices={() => navigateWorkspace("customer")}
                    onCreateInvoice={handleCreateInvoice}
                    onCancelInvoice={handleCancelInvoice}
                    onShield={handleShield}
                    onPayEmployee={handlePayEmployee}
                  />
                )}
                {tab === "customer" && (
                  <CustomerView
                    snapshot={snapshot}
                    busy={busy}
                    inspectorMode={inspectorMode}
                    onPayInvoice={handlePayInvoice}
                    onCreateNewInvoice={() => {
                      setDockRequest((prev) => ({ tab: "invoice", seq: (prev?.seq ?? 0) + 1 }));
                      navigateWorkspace("company");
                    }}
                  />
                )}
                {tab === "employee" && (
                  <EmployeeView
                    snapshot={snapshot}
                    busy={busy}
                    inspectorMode={inspectorMode}
                    onWithdraw={handleWithdrawEmployee}
                    onGenerateProofOfIncome={handleGenerateProofOfIncome}
                    onVerifyProofOfIncome={(artifact) => opalRuntime.verifyProofOfIncome(artifact)}
                    onVerifyExternalProof={(rawJson) => opalRuntime.verifyProofBundleJson(rawJson)}
                  />
                )}
                {tab === "auditor" && (
                  <AuditorView
                    snapshot={snapshot}
                    inspectorMode={inspectorMode}
                    auditorKeyInput={auditorKey}
                    onApplyAuditorKey={applyAuditorKeyInstant}
                    onClearAuditorKey={() => applyAuditorKeyInstant("")}
                    onExportCsv={handleExportCsv}
                  />
                )}
              </>
            )}
          </div>

          {/* Quiet Inset Canvas Footer */}
          <footer className="border-t border-[#0B0D11]/[0.06] px-5 py-4 text-[11px] text-[#667085] sm:px-8 lg:px-10">
            <div className="mx-auto flex max-w-[1060px] flex-wrap items-center justify-between gap-3">
              <span>Opal · Confidential Business Payroll &amp; Invoicing · Built on Stellar</span>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setInspectorMode((v) => !v)}
                  className="cursor-pointer font-medium text-[#475467] hover:text-[#0B0D11]"
                >
                  {inspectorMode ? "Hide Protocol 30 Inspector" : "Inspect Protocol 30 Proofs"}
                </button>
                <span aria-hidden="true">·</span>
                {inspectorMode ? (
                  <span className="font-mono">
                    Testnet ·{" "}
                    <span className={proverCaps.crossOriginIsolated ? "text-[#0A6B63]" : undefined}>
                      {proverCaps.crossOriginIsolated
                        ? `Browser ZK Ready (${proverCaps.threads}T)`
                        : "Browser ZK Ready"}
                    </span>
                  </span>
                ) : (
                  <span>Stellar Testnet · Private proofs ready</span>
                )}
              </div>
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
        inspectorMode={inspectorMode}
        onNavigate={(next) => navigateWorkspace(next)}
        onGoLanding={navigateLanding}
        onToggleAuditor={() => {
          navigateWorkspace("auditor");
          if (auditorUnlocked) {
            void applyAuditorKeyInstant("");
          } else {
            const k =
              snapshot?.deployment.sandbox.auditor.viewKeyHex ??
              TESTNET_DEPLOYMENT.sandbox.auditor.viewKeyHex;
            void applyAuditorKeyInstant(k);
          }
        }}
        onToggleInspector={() => setInspectorMode((v) => !v)}
        onExportCsv={handleExportCsv}
        onSync={() => void refresh()}
        onInspectInvoice={(inv) => {
          navigateWorkspace("company");
          setInspectedInvoice(inv);
        }}
      />
    </div>
  );
}
