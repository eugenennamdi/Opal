import React, { useCallback, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import {
  ArrowsClockwise,
  Buildings,
  Eye,
  Fingerprint,
  Receipt,
  UserCircle,
} from "@phosphor-icons/react";
import { STELLAR_TESTNET, type ConnectedPasskeyWallet, type TransferEvent } from "@vire/sdk";
import {
  vireRuntime,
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
import { CompanyView } from "./components/CompanyView";
import { CustomerView } from "./components/CustomerView";
import { EmployeeView } from "./components/EmployeeView";
import { AuditorView } from "./components/AuditorView";
import { PasskeyModal } from "./components/PasskeyModal";

type RoleTab = "company" | "customer" | "employee" | "auditor";

const TABS: readonly SegmentOption<RoleTab>[] = [
  { id: "company", label: "Treasury", icon: <Buildings size={14} weight="regular" />, shortcut: "1" },
  { id: "customer", label: "Customer", icon: <Receipt size={14} weight="regular" />, shortcut: "2" },
  { id: "employee", label: "Employee", icon: <UserCircle size={14} weight="regular" />, shortcut: "3" },
  { id: "auditor", label: "Auditor", icon: <Eye size={14} weight="regular" />, shortcut: "4" },
];

export function App() {
  const [tab, setTab] = useState<RoleTab>("company");
  const [keyboardNav, setKeyboardNav] = useState(false);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [auditorKey, setAuditorKey] = useState("");
  const [passkeyOpen, setPasskeyOpen] = useState(false);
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

  // Emil rule: keyboard-initiated navigation has 0ms animation lag
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || passkeyOpen) return;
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
      if (next) {
        setKeyboardNav(true);
        setTab(next);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [passkeyOpen]);

  const handleTabClick = (next: RoleTab) => {
    setKeyboardNav(false);
    setTab(next);
  };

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
        onProgress: (step) => toast.loading("Generating ZK Proof of Income", { id: toastId, description: step }),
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

  return (
    <div className="relative min-h-dvh bg-[#F8F8F6] text-[#141413]">
      <div className="vire-grain" aria-hidden="true" />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-[8px] focus:bg-[#141413] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      {/* Emil Kowalski Sonner Toaster — styled to Vire warm obsidian surface tokens */}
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
              "0 8px 24px -4px rgba(20, 20, 19, 0.1), 0 2px 6px -1px rgba(20, 20, 19, 0.04)",
          },
        }}
      />

      {/* Quiet Single-Line Studio Header */}
      <header className="sticky top-0 z-30 border-b border-[#141413]/[0.07] bg-[#F8F8F6]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Left: Brand + quiet network pulse */}
          <div className="flex shrink-0 items-center gap-2.5">
            <VireMark />
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              <span className="text-[15px] font-semibold tracking-[-0.025em] text-[#141413]">
                Vire
              </span>
              <span className="hidden items-center gap-1.5 whitespace-nowrap text-[11px] font-medium text-[#7A7974] sm:inline-flex">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0E6F4E]" />
                Protocol 30
              </span>
            </div>
          </div>

          {/* Center: Emil clip-path dual-layer role switcher */}
          <SegmentedControl
            ariaLabel="Workspace perspective"
            options={TABS}
            value={tab}
            onChange={handleTabClick}
            instant={keyboardNav}
            className="hidden md:inline-flex"
          />

          {/* Right: Quiet Sync + Passkey CTA */}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void refresh()}
              disabled={loading || syncing || busy}
              title="Re-sync state directly from Stellar Protocol 30 Testnet RPC"
              aria-label="Sync Stellar Testnet state"
              className="px-2"
            >
              <ArrowsClockwise
                size={15}
                weight="bold"
                className={syncing || loading ? "vire-spin-fast text-[#141413]" : "text-[#52514D]"}
              />
              <span className="hidden sm:inline text-[#52514D]">Sync</span>
            </Button>

            <Button
              type="button"
              variant={connectedPasskey ? "secondary" : "default"}
              size="sm"
              onClick={() => setPasskeyOpen(true)}
            >
              <Fingerprint
                size={14}
                weight="bold"
                className={connectedPasskey ? "text-[#0E6F4E]" : undefined}
              />
              <span>{connectedPasskey ? "Passkey active" : "Passkey"}</span>
            </Button>
          </div>
        </div>

        {/* Mobile Role Bar */}
        <div className="border-t border-[#141413]/[0.06] px-4 py-2 md:hidden">
          <SegmentedControl
            ariaLabel="Workspace perspective"
            options={TABS}
            value={tab}
            onChange={handleTabClick}
            instant={keyboardNav}
            className="w-full"
          />
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto max-w-[1120px] px-4 pb-16 pt-10 sm:px-6">
        {loading || !snapshot ? (
          <WorkspaceSkeleton />
        ) : (
          <>
            {tab === "company" && (
              <CompanyView
                snapshot={snapshot}
                busy={busy}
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
      </main>

      {/* Quiet Architectural Footer */}
      <footer className="border-t border-[#141413]/[0.07]">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-4 py-5 text-[11.5px] text-[#7A7974] sm:px-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-medium text-[#52514D]">Protocol 30 Testnet</span>
            {snapshot && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span>Vault</span>
                  <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span>Confidential vUSDC</span>
                  <CopyChip
                    value={snapshot.deployment.contracts.confidentialToken}
                    explorerKind="contract"
                  />
                </span>
                <span className="hidden items-center gap-1.5 lg:inline-flex">
                  <span>Verifier</span>
                  <CopyChip value={snapshot.deployment.contracts.verifier} explorerKind="contract" />
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#7A7974]">
            {snapshot && <span>Ledger #{snapshot.latestLedger}</span>}
            <span aria-hidden="true">·</span>
            <span>
              {snapshot?.submissionMode === "relayer" ? "Gasless Relayer" : "Direct RPC"}
            </span>
            <span aria-hidden="true">·</span>
            <span className={proverCaps.crossOriginIsolated ? "text-[#0E6F4E]" : undefined}>
              WASM Isolation: {proverCaps.crossOriginIsolated ? `ON (${proverCaps.threads} threads)` : "Single-thread"}
            </span>
          </div>
        </div>
      </footer>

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
