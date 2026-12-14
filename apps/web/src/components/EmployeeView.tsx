import React, { useState } from "react";
import {
  ArrowDownLeft,
  Certificate,
  CheckCircle,
  LockSimple,
  ShieldCheck,
  UserCircle,
} from "@phosphor-icons/react";
import { formatUsdc, type TransferEvent } from "@vire/sdk";
import type { ProofOfIncomeArtifact, WorkspaceSnapshot } from "../lib/vire-runtime";
import { Badge, CopyChip } from "./UiPrimitives";

export function EmployeeView({
  snapshot,
  busy,
  onWithdraw,
  onGenerateProofOfIncome,
  onVerifyProofOfIncome,
}: {
  snapshot: WorkspaceSnapshot;
  busy: boolean;
  onWithdraw: (p: { employeeIndex: number; amountUsdc: string }) => Promise<void>;
  onGenerateProofOfIncome: (p: {
    employeeIndex: number;
    event: TransferEvent;
  }) => Promise<ProofOfIncomeArtifact>;
  onVerifyProofOfIncome: (artifact: ProofOfIncomeArtifact) => Promise<{
    amount: bigint;
    verifyMs: number;
    eventTxHash: string;
    ledger: number;
    steps: string[];
  }>;
}) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [withdrawAmount, setWithdrawAmount] = useState("500");
  const [artifact, setArtifact] = useState<ProofOfIncomeArtifact | null>(null);
  const [verification, setVerification] = useState<{
    amount: bigint;
    verifyMs: number;
    eventTxHash: string;
    ledger: number;
    steps: string[];
  } | null>(null);
  const [verifying, setVerifying] = useState(false);

  const emp = snapshot.employees[selectedIdx]!;

  // Filter confidential transfers paid to THIS employee
  const myPayouts = snapshot.report.payrollEntries.filter(
    (entry) => entry.type === "transfer" && entry.to === emp.publicKey,
  );

  const handleGenerate = async (ev: TransferEvent) => {
    setVerification(null);
    const out = await onGenerateProofOfIncome({ employeeIndex: selectedIdx, event: ev });
    setArtifact(out);
  };

  const handleVerify = async () => {
    if (!artifact) return;
    setVerifying(true);
    try {
      const res = await onVerifyProofOfIncome(artifact);
      setVerification(res);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="animate-enter space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EAEAEA] pb-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
            Employee & Contractor Portal · Zero-DB Event Recovery
          </p>
          <h1 className="font-editorial mt-1.5 text-3xl font-medium text-[#111111] sm:text-4xl">
            Private compensation with verifiable proof of income.
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-[8px] border border-[#EAEAEA] bg-[#F7F6F3] p-1">
          {snapshot.employees.map((item, idx) => (
            <button
              key={item.publicKey}
              type="button"
              onClick={() => {
                setSelectedIdx(idx);
                setArtifact(null);
                setVerification(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition ${
                selectedIdx === idx
                  ? "bg-white text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                  : "text-[#5B5B57] hover:text-[#111111]"
              }`}
            >
              <UserCircle size={14} weight={selectedIdx === idx ? "fill" : "regular"} />
              {item.name.split(" ")[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Employee Balance Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="vire-card p-5">
          <div className="flex items-center justify-between text-[#787774]">
            <span className="text-xs font-medium">Private Confidential Balance</span>
            <LockSimple size={16} weight="bold" />
          </div>
          <p className="tabular-nums mt-3 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(emp.totalConfidential)}
          </p>
          <p className="mt-1.5 text-xs text-[#787774]">
            Reconstructed client-side from Stellar Testnet events (no coworker can read this)
          </p>
        </div>

        <div className="vire-card p-5">
          <div className="flex items-center justify-between text-[#787774]">
            <span className="text-xs font-medium">Public vUSDC Wallet Balance</span>
            <ArrowDownLeft size={16} weight="bold" />
          </div>
          <p className="tabular-nums mt-3 font-mono text-2xl font-semibold text-[#111111]">
            {formatUsdc(emp.publicUsdcBalance)}
          </p>
          <div className="mt-1.5">
            <CopyChip value={emp.publicKey} explorerKind="account" />
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onWithdraw({ employeeIndex: selectedIdx, amountUsdc: withdrawAmount });
          }}
          className="vire-card p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111111]">Unshield to Public vUSDC</span>
            <Badge tone="neutral">UltraHonk</Badge>
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              required
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              className="w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-1.5 font-mono text-xs text-[#111111]"
              placeholder="500"
            />
            <button
              type="submit"
              disabled={busy || emp.totalConfidential <= 0n}
              className="vire-btn-primary shrink-0 px-3.5 py-1.5 text-xs"
            >
              Withdraw
            </button>
          </div>
          <p className="mt-2 text-[11px] text-[#787774]">
            Auto-merges incoming pay and proves withdrawal in browser WASM.
          </p>
        </form>
      </div>

      {/* Private Payroll History + 1-Click Proof of Income */}
      <div className="vire-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEAEA] px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[#111111]">
              Confidential Payouts Received by {emp.name} ({myPayouts.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#787774]">
              Generate a cryptographic ZK Proof of Income for a bank, landlord, or visa application
              without exposing your total balance or coworkers&apos; salaries.
            </p>
          </div>
          <Badge tone="green">Selective Disclosure</Badge>
        </div>

        <div className="divide-y divide-[#EAEAEA]">
          {myPayouts.map((entry) => (
            <div
              key={entry.cursor}
              className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="red">Amount Hidden On-Chain</Badge>
                  <span className="font-mono text-xs text-[#787774]">
                    Ledger #{entry.ledger}
                  </span>
                  <CopyChip value={entry.txHash} explorerKind="tx" />
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-[#787774]">
                  v_tilde ciphertext: {entry.publicView.encryptedAmountHex.slice(0, 26)}…
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleGenerate(entry.rawEvent as TransferEvent)}
                className="vire-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <Certificate size={14} weight="bold" />
                Generate Proof of Income (ZK)
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Generated ZK Proof of Income Receipt + 3rd-Party Verifier Card */}
      {artifact && (
        <div className="vire-card animate-enter border-[#C5E3F8] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAEAEA] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <Certificate size={18} weight="bold" className="text-[#1F6C9F]" />
                <h3 className="text-base font-semibold text-[#111111]">
                  ZK Proof of Income Receipt — {artifact.employeeName}
                </h3>
                <Badge tone="blue">disclose_recipient · ZK UltraHonk</Badge>
              </div>
              <p className="mt-1 text-xs text-[#5B5B57]">
                Generated client-side in{" "}
                <span className="font-mono font-semibold text-[#111111]">
                  {(artifact.proveMs / 1000).toFixed(2)}s
                </span>{" "}
                · Proof size{" "}
                <span className="font-mono">
                  {Math.floor(artifact.bundle.proof.replace(/^0x/, "").length / 2)} bytes
                </span>{" "}
                ·
                Pinned to live Testnet tx <CopyChip value={artifact.txHash} explorerKind="tx" />
              </p>
            </div>
            <button
              type="button"
              disabled={verifying}
              onClick={handleVerify}
              className="vire-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <ShieldCheck size={15} weight="bold" />
              {verifying ? "Verifying Against Stellar Testnet…" : "Verify as Landlord / Bank"}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-[8px] border border-[#EAEAEA] bg-[#F7F6F3] p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#787774]">
                Portable Zero-Knowledge Proof Bundle (JSON)
              </p>
              <pre className="mt-2 max-h-44 overflow-auto font-mono text-[11px] text-[#2F3437]">
                {JSON.stringify(
                  {
                    circuitId: artifact.bundle.circuitId,
                    refE: artifact.bundle.refE,
                    requestNonce: artifact.request.nu.slice(0, 18) + "…",
                    disclosedCiphertext: artifact.bundle.vTildeDisc.slice(0, 18) + "…",
                    proofBytes: Math.floor(artifact.bundle.proof.replace(/^0x/, "").length / 2),
                    proofTail: "…" + artifact.bundle.proof.slice(-32),
                  },
                  null,
                  2,
                )}
              </pre>
            </div>

            <div className="rounded-[8px] border border-[#EAEAEA] bg-white p-4">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#787774]">
                Third-Party Cryptographic Verification Result
              </p>
              {verification ? (
                <div className="mt-2.5 space-y-2.5">
                  <div className="flex items-center justify-between rounded-[6px] border border-[#D4E4D2] bg-[#EDF3EC] px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#346538]">
                      <CheckCircle size={16} weight="fill" />
                      Verified Salary Payment
                    </span>
                    <span className="tabular-nums font-mono text-lg font-semibold text-[#346538]">
                      {formatUsdc(verification.amount)}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-[#5B5B57]">
                    Verified in {verification.verifyMs} ms against live Protocol 30 Testnet ledger #
                    {verification.ledger}
                  </p>
                  <ul className="space-y-1 border-t border-[#EAEAEA] pt-2 text-[11px] text-[#4A4A47]">
                    {verification.steps.map((s, i) => (
                      <li key={i} className="font-mono">
                        ✓ {s}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-3 text-xs text-[#787774]">
                  Click <strong>Verify as Landlord / Bank</strong> to resolve the on-chain event
                  directly from Stellar Testnet RPC, look up {artifact.employeeName}&apos;s on-chain
                  viewing key, pin the circuit VK, verify the ZK UltraHonk proof in WASM, and
                  decrypt the exact proven income amount.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
