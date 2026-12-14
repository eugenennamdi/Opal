import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowsClockwise,
  Buildings,
  Eye,
  Fingerprint,
  Receipt,
  UserCircle,
} from "@phosphor-icons/react";
import { type ConnectedPasskeyWallet, type TransferEvent } from "@vire/sdk";
import {
  vireRuntime,
  type ProofOfIncomeArtifact,
  type WorkspaceSnapshot,
} from "./lib/vire-runtime";
import { getBrowserProverCapabilities } from "./lib/prover";
import { ActivityBanner, Badge, CopyChip, type ActivityNotice } from "./components/UiPrimitives";
import { CompanyView } from "./components/CompanyView";
import { CustomerView } from "./components/CustomerView";
import { EmployeeView } from "./components/EmployeeView";
import { AuditorView } from "./components/AuditorView";
import { PasskeyModal } from "./components/PasskeyModal";

type RoleTab = "company" | "customer" | "employee" | "auditor";

const TABS: Array<{ id: RoleTab; label: string; icon: React.ReactNode }> = [
  { id: "company", label: "Treasury", icon: <Buildings size={15} weight="bold" /> },
  { id: "customer", label: "Customer", icon: <Receipt size={15} weight="bold" /> },
  { id: "employee", label: "Employee", icon: <UserCircle size={15} weight="bold" /> },
  { id: "auditor", label: "Auditor & X-Ray", icon: <Eye size={15} weight="bold" /> },
];

export function App() {
  const [tab, setTab] = useState<RoleTab>("company");
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<ActivityNotice | null>(null);
  const [auditorKey, setAuditorKey] = useState("");
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [connectedPasskey, setConnectedPasskey] = useState<ConnectedPasskeyWallet | null>(null);

  const proverCaps = getBrowserProverCapabilities();

  const refresh = useCallback(
    async (keyOverride?: string) => {
      const keyToUse = keyOverride !== undefined ? keyOverride : auditorKey;
      try {
        const snap = await vireRuntime.loadWorkspace(keyToUse || undefined);
        setSnapshot(snap);
      } catch (err) {
        setNotice({
          status: "error",
          title: "Failed to sync Stellar Protocol 30 Testnet state",
          detail: String((err as Error)?.message ?? err),
        });
      } finally {
        setLoading(false);
      }
    },
    [auditorKey],
  );

  useEffect(() => {
    void refresh("");
  }, [refresh]);

  const runAction = async (
    initialTitle: string,
    fn: (setProgress: (step: string) => void) => Promise<{
      title: string;
      detail?: string;
      txHash?: string;
      meta?: string;
    }>,
  ) => {
    setBusy(true);
    setNotice({ status: "busy", title: initialTitle });
    try {
      const result = await fn((step) =>
        setNotice({ status: "busy", title: initialTitle, detail: step }),
      );
      setNotice({ status: "success", ...result });
      await refresh();
    } catch (err) {
      setNotice({
        status: "error",
        title: `${initialTitle} failed`,
        detail: String((err as Error)?.message ?? err),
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
    await runAction(`Issuing Invoice #${p.invoiceId}`, async (onProgress) => {
      const res = await vireRuntime.createInvoice({ ...p, onProgress });
      return {
        title: `Invoice #${p.invoiceId} issued with CAP-84 W-address`,
        detail: `Deposit address: ${res.muxedAddress}`,
        txHash: res.hash,
        meta: `Mode: ${res.mode} · CPU: ${res.cpuInsns?.toLocaleString() ?? "n/a"}`,
      };
    });
  };

  const handlePayInvoice = async (p: {
    invoiceId: bigint;
    amountUsdc: string;
    rail: "raw_sac" | "hosted";
  }) => {
    await runAction(
      `Paying Invoice #${p.invoiceId.toString()} ($${p.amountUsdc} vUSDC)`,
      async (onProgress) => {
        const res = await vireRuntime.payInvoice({ ...p, onProgress });
        return {
          title: `Invoice #${p.invoiceId.toString()} paid via ${
            p.rail === "raw_sac" ? "raw vUSDC_SAC.transfer (W-address)" : "hosted VireVault.pay_invoice"
          }`,
          detail: "CAP-84 to_muxed_id event recorded on Protocol 30 Testnet.",
          txHash: res.hash,
          meta: `Mode: ${res.mode} · CPU: ${res.cpuInsns?.toLocaleString() ?? "n/a"}`,
        };
      },
    );
  };

  const handleShield = async (p: { amountUsdc: string; invoiceIds: bigint[] }) => {
    await runAction(`Shielding $${p.amountUsdc} vUSDC to Confidential Payroll`, async (onProgress) => {
      const { shieldRes } = await vireRuntime.shieldToPayroll({ ...p, onProgress });
      return {
        title: `Shielded $${p.amountUsdc} vUSDC prooflessly into Confidential Payroll Pool`,
        detail: "Lump-sum batch anchored on-chain and merged into spendable balance.",
        txHash: shieldRes.hash,
        meta: `Mode: ${shieldRes.mode} · Vault CPU: ${shieldRes.cpuInsns?.toLocaleString() ?? "n/a"}`,
      };
    });
  };

  const handlePayEmployee = async (p: { employeeIndex: number; amountUsdc: string }) => {
    const targetName = snapshot?.employees[p.employeeIndex]?.name ?? "Recipient";
    await runAction(`Private Payroll → ${targetName}`, async (onProgress) => {
      const res = await vireRuntime.sendConfidentialPayout({ ...p, onProgress });
      return {
        title: `Paid ${targetName} privately on Protocol 30 Testnet`,
        detail:
          "Amount hidden via Grumpkin Pedersen commitments + UltraHonk proof. Open Auditor & X-Ray to inspect raw chain ciphertext vs. decrypted books.",
        txHash: res.hash,
        meta: `Browser UltraHonk prove: ${(res.proveMs / 1000).toFixed(2)}s · On-chain CPU: ${res.cpuInsns?.toLocaleString() ?? "n/a"} · Mode: ${res.mode}`,
      };
    });
  };

  const handleWithdrawEmployee = async (p: { employeeIndex: number; amountUsdc: string }) => {
    const targetName = snapshot?.employees[p.employeeIndex]?.name ?? "Employee";
    await runAction(`Unshielding $${p.amountUsdc} vUSDC for ${targetName}`, async (onProgress) => {
      const res = await vireRuntime.withdrawEmployeeConfidential({ ...p, onProgress });
      return {
        title: `Unshielded $${p.amountUsdc} vUSDC to ${targetName}'s public wallet`,
        detail: "UltraHonk withdrawal proof verified on-chain and remaining private balance preserved.",
        txHash: res.hash,
        meta: `Browser UltraHonk prove: ${(res.proveMs / 1000).toFixed(2)}s · On-chain CPU: ${res.cpuInsns?.toLocaleString() ?? "n/a"}`,
      };
    });
  };

  const handleGenerateProofOfIncome = async (p: {
    employeeIndex: number;
    event: TransferEvent;
  }): Promise<ProofOfIncomeArtifact> => {
    setBusy(true);
    setNotice({
      status: "busy",
      title: "Generating ZK Proof of Income (disclose_recipient)",
      detail: "Running Noir ZK UltraHonk circuit in browser WASM…",
    });
    try {
      const out = await vireRuntime.generateProofOfIncome({
        ...p,
        onProgress: (step) =>
          setNotice({ status: "busy", title: "Generating ZK Proof of Income", detail: step }),
      });
      setNotice({
        status: "success",
        title: `ZK Proof of Income generated for ${out.employeeName}`,
        detail: "Click Verify as Landlord / Bank below to validate directly against Stellar Testnet RPC.",
        meta: `Browser ZK UltraHonk prove: ${(out.proveMs / 1000).toFixed(2)}s · Proof size: ${Math.floor(out.bundle.proof.replace(/^0x/, "").length / 2)} bytes`,
      });
      return out;
    } catch (err) {
      setNotice({
        status: "error",
        title: "Proof of Income generation failed",
        detail: String((err as Error)?.message ?? err),
      });
      throw err;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#111111]">
      {/* Sticky Minimalist Header */}
      <header className="sticky top-0 z-30 border-b border-[#EAEAEA] bg-[#FBFBFA]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#111111] font-editorial text-sm font-semibold text-white">
              V
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-editorial text-lg font-semibold tracking-tight text-[#111111]">
                  Vire
                </span>
                <Badge tone="blue">P30 Testnet</Badge>
                {snapshot && (
                  <Badge tone={snapshot.submissionMode === "relayer" ? "green" : "neutral"}>
                    {snapshot.submissionMode === "relayer" ? "Gasless Relayer" : "Direct RPC"}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* 4-Role Instant Sandbox Switcher */}
          <nav className="flex flex-wrap items-center gap-1 rounded-[8px] border border-[#EAEAEA] bg-[#F2F1EE] p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition ${
                  tab === t.id
                    ? "bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                    : "text-[#5B5B57] hover:text-[#111111]"
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>

          {/* Actions: Refresh + Connect Passkey */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading || busy}
              title="Re-sync all state directly from Stellar Testnet RPC"
              className="vire-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
            >
              <ArrowsClockwise size={14} weight="bold" className={loading ? "animate-spin" : ""} />
              <span className="hidden sm:inline">Sync</span>
            </button>
            <button
              type="button"
              onClick={() => setPasskeyOpen(true)}
              className="vire-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Fingerprint size={14} weight="bold" />
              <span>{connectedPasskey ? "Passkey Connected" : "Passkey / Wallet"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <ActivityBanner notice={notice} onDismiss={() => setNotice(null)} />

        {loading || !snapshot ? (
          <div className="vire-card p-12 text-center">
            <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-[#111111] border-t-transparent" />
            <p className="mt-3 text-sm font-medium text-[#111111]">
              Reconstructing Treasury & Confidential Commitments from Stellar Protocol 30 Testnet…
            </p>
            <p className="mt-1 text-xs text-[#787774]">
              Zero backend database—all invoices, shielded balances, and audit channels load
              directly from on-chain Soroban RPC events.
            </p>
          </div>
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
              <CustomerView
                snapshot={snapshot}
                busy={busy}
                onPayInvoice={handlePayInvoice}
              />
            )}
            {tab === "employee" && (
              <EmployeeView
                snapshot={snapshot}
                busy={busy}
                onWithdraw={handleWithdrawEmployee}
                onGenerateProofOfIncome={handleGenerateProofOfIncome}
                onVerifyProofOfIncome={(art) => vireRuntime.verifyProofOfIncome(art)}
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

      {/* Compact Cryptographic Footer */}
      {snapshot && (
        <footer className="mt-16 border-t border-[#EAEAEA] bg-[#F7F6F3] py-6 text-xs text-[#5B5B57]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="font-medium text-[#111111]">Live Protocol 30 Testnet Contracts:</span>
              <span className="inline-flex items-center gap-1">
                Vault <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
              </span>
              <span className="inline-flex items-center gap-1">
                Confidential vUSDC{" "}
                <CopyChip
                  value={snapshot.deployment.contracts.confidentialToken}
                  explorerKind="contract"
                />
              </span>
              <span className="inline-flex items-center gap-1">
                UltraHonk Verifier{" "}
                <CopyChip value={snapshot.deployment.contracts.verifier} explorerKind="contract" />
              </span>
            </div>
            <div className="font-mono text-[11px] text-[#787774]">
              Ledger #{snapshot.latestLedger} · WASM Isolation:{" "}
              {proverCaps.crossOriginIsolated ? `ON (${proverCaps.threads} threads)` : "Single-thread"}
            </div>
          </div>
        </footer>
      )}

      <PasskeyModal
        open={passkeyOpen}
        onClose={() => setPasskeyOpen(false)}
        connectedWallet={connectedPasskey}
        onConnected={(w) => {
          setConnectedPasskey(w);
          setPasskeyOpen(false);
          setNotice({
            status: "success",
            title: "Passkey Smart Account deployed & connected",
            detail: `Gasless WebAuthn P-256 Smart Account: ${w.contractId}`,
          });
        }}
        onDisconnect={() => {
          setConnectedPasskey(null);
          setPasskeyOpen(false);
        }}
      />
    </div>
  );
}
export default App;
