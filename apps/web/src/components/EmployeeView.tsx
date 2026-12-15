import React, { useMemo, useState } from "react";
import {
  Certificate,
  Check,
  CheckCircle,
  Copy,
  LockSimple,
  ShieldCheck,
} from "@phosphor-icons/react";
import { formatUsdc, type TransferEvent } from "@vire/sdk";
import type { ProofOfIncomeArtifact, WorkspaceSnapshot } from "../lib/vire-runtime";
import {
  Button,
  CopyChip,
  Input,
  SegmentedControl,
  Tag,
  truncateMid,
  type SegmentOption,
} from "./ui/primitives";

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
  const [copiedBundle, setCopiedBundle] = useState(false);
  const [verification, setVerification] = useState<{
    amount: bigint;
    verifyMs: number;
    eventTxHash: string;
    ledger: number;
    steps: string[];
  } | null>(null);
  const [verifying, setVerifying] = useState(false);

  const emp = snapshot.employees[selectedIdx]!;

  const employeeOptions: readonly SegmentOption<string>[] = useMemo(
    () =>
      snapshot.employees.map((item, idx) => ({
        id: String(idx),
        label: item.name.split(" ")[0]!,
      })),
    [snapshot.employees],
  );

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

  const handleCopyBundle = async () => {
    if (!artifact) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify({ request: artifact.request, bundle: artifact.bundle }, null, 2),
      );
      setCopiedBundle(true);
      setTimeout(() => setCopiedBundle(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="vire-stagger space-y-8">
      {/* Header + Emil clip-path Employee Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[58ch]">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#7A7974]">
            {emp.name} · {emp.role}
          </p>
          <h1 className="font-editorial mt-2 text-[34px] font-normal text-[#141413] sm:text-[42px]">
            Private pay, verifiable on demand.
          </h1>
        </div>

        <SegmentedControl
          ariaLabel="Select employee account"
          options={employeeOptions}
          value={String(selectedIdx)}
          onChange={(id) => {
            setSelectedIdx(Number(id));
            setArtifact(null);
            setVerification(null);
          }}
        />
      </div>

      {/* Unified Balance & Unshield Strip (1 architectural surface, 3 cells) */}
      <section className="vire-surface grid grid-cols-1 divide-y divide-[#141413]/[0.07] md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#7A7974]">Private confidential balance</p>
            <LockSimple size={13} weight="bold" className="text-[#0E6F4E]" />
          </div>
          <p className="tabular-nums mt-2 font-mono text-[26px] font-medium tracking-[-0.03em] text-[#141413]">
            {formatUsdc(emp.totalConfidential)}
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
            Reconstructed client-side from Testnet events
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#7A7974]">Public vUSDC wallet</p>
          <p className="tabular-nums mt-2 font-mono text-[26px] font-medium tracking-[-0.03em] text-[#141413]">
            {formatUsdc(emp.publicUsdcBalance)}
          </p>
          <div className="mt-2">
            <CopyChip value={emp.publicKey} explorerKind="account" />
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onWithdraw({ employeeIndex: selectedIdx, amountUsdc: withdrawAmount });
          }}
          className="bg-[#FBFBF9] p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#141413]">Unshield to public wallet</span>
            <button
              type="button"
              disabled={emp.totalConfidential <= 0n}
              onClick={() =>
                setWithdrawAmount((Number(emp.totalConfidential) / 1e7).toFixed(2))
              }
              className="vire-press cursor-pointer rounded-[5px] bg-[#EFECE6] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#52514D] hover:bg-[#E4E1DA] hover:text-[#141413] disabled:opacity-40"
            >
              Max
            </button>
          </div>
          <div className="mt-2.5 flex gap-2">
            <Input
              type="text"
              required
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              suffix="vUSDC"
              className="font-mono"
            />
            <Button type="submit" size="md" disabled={busy || emp.totalConfidential <= 0n}>
              Withdraw
            </Button>
          </div>
          <p className="mt-2 text-[11px] text-[#7A7974]">
            Auto-merges incoming pay and proves withdrawal in WASM.
          </p>
        </form>
      </section>

      {/* Confidential Payout History + 1-Click Proof of Income */}
      <section className="vire-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141413]/[0.07] px-6 py-4">
          <div>
            <div className="flex items-baseline gap-2">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                Confidential payouts received
              </h2>
              <span className="font-mono text-xs text-[#7A7974]">{myPayouts.length}</span>
            </div>
            <p className="mt-0.5 text-xs text-[#7A7974]">
              Generate a portable ZK Proof of Income for a bank or landlord without exposing
              coworkers or total balance.
            </p>
          </div>
          <Tag tone="neutral">disclose_recipient · ZK</Tag>
        </div>

        <div className="divide-y divide-[#141413]/[0.06]">
          {myPayouts.map((entry) => (
            <div
              key={entry.cursor}
              className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors duration-150 hover:bg-[#FAF9F6]"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Tag tone="crimson">Hidden on-chain</Tag>
                  <span className="font-mono text-xs text-[#52514D]">Ledger #{entry.ledger}</span>
                  <CopyChip value={entry.txHash} explorerKind="tx" />
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-[#7A7974]">
                  v_tilde {entry.publicView.encryptedAmountHex.slice(0, 28)}…
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => handleGenerate(entry.rawEvent as TransferEvent)}
              >
                <Certificate size={14} weight="bold" />
                Generate Proof of Income (ZK)
              </Button>
            </div>
          ))}
        </div>
      </section>

      {/* Generated ZK Proof of Income Receipt + Third-Party Verifier */}
      {artifact && (
        <section className="vire-surface vire-enter overflow-hidden shadow-[0_0_0_1px_rgba(14,111,78,0.22),0_4px_16px_rgba(20,20,19,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#141413]/[0.07] bg-[#FBFBF9] px-6 py-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Certificate size={16} weight="bold" className="text-[#0E6F4E]" />
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                  ZK Proof of Income receipt — {artifact.employeeName}
                </h3>
                <Tag tone="emerald">ZK UltraHonk</Tag>
              </div>
              <p className="mt-1 text-xs text-[#7A7974]">
                Proved client-side in{" "}
                <span className="font-mono font-medium text-[#141413]">
                  {(artifact.proveMs / 1000).toFixed(2)}s
                </span>{" "}
                ·{" "}
                <span className="font-mono">
                  {Math.floor(artifact.bundle.proof.replace(/^0x/, "").length / 2).toLocaleString()}{" "}
                  bytes
                </span>{" "}
                · Pinned to <CopyChip value={artifact.txHash} explorerKind="tx" />
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={handleCopyBundle}>
                {copiedBundle ? (
                  <>
                    <Check size={13} weight="bold" className="text-[#0E6F4E]" />
                    Copied JSON
                  </>
                ) : (
                  <>
                    <Copy size={13} weight="regular" />
                    Copy bundle
                  </>
                )}
              </Button>
              <Button type="button" variant="default" size="sm" disabled={verifying} onClick={handleVerify}>
                <ShieldCheck size={14} weight="bold" />
                {verifying ? "Verifying on Stellar Testnet…" : "Verify as Landlord / Bank"}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#141413]/[0.07] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="bg-[#FAF9F6] p-5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
                Portable ZK proof bundle
              </p>
              <pre className="mt-2.5 max-h-52 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-[#2F2F2C]">
                {JSON.stringify(
                  {
                    circuitId: artifact.bundle.circuitId,
                    refE: {
                      ledger: artifact.bundle.refE.ledger,
                      txHash: truncateMid(artifact.bundle.refE.txHash, 10, 8),
                    },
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

            <div className="p-5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
                Third-party cryptographic verification
              </p>

              {verification ? (
                <div className="vire-enter mt-3 space-y-3">
                  <div className="flex items-center justify-between rounded-[8px] bg-[#EAF5F0] px-4 py-3 shadow-[inset_0_0_0_1px_rgba(14,111,78,0.16)]">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0E6F4E]">
                      <CheckCircle size={16} weight="fill" />
                      Verified Salary Payment
                    </span>
                    <span className="tabular-nums font-mono text-xl font-medium text-[#0E6F4E]">
                      {formatUsdc(verification.amount)}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-[#7A7974]">
                    Verified in {verification.verifyMs} ms against live Protocol 30 ledger #
                    {verification.ledger}
                  </p>
                  <ul className="space-y-1.5 border-t border-[#141413]/[0.07] pt-3 text-[11px] text-[#52514D]">
                    {verification.steps.map((s, i) => (
                      <li key={i} className="flex items-start gap-2 font-mono">
                        <Check size={12} weight="bold" className="mt-0.5 shrink-0 text-[#0E6F4E]" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-3 max-w-[46ch] text-xs leading-relaxed text-[#7A7974]">
                  Click <span className="font-medium text-[#141413]">Verify as Landlord / Bank</span>{" "}
                  to fetch the event directly from Stellar Testnet RPC, read{" "}
                  {artifact.employeeName}&apos;s on-chain viewing key, validate the pinned VK, and
                  verify the ZK UltraHonk proof client-side.
                </p>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
