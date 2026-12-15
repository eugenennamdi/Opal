import React, { useMemo, useState } from "react";
import {
  CaretDown,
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
import { cn } from "../lib/utils";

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
  const [showRawBundle, setShowRawBundle] = useState(false);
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
    setShowRawBundle(false);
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
    <div className="vire-stagger space-y-7">
      {/* Header + Emil clip-path Employee Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#141413]/[0.07] pb-6">
        <div className="max-w-[56ch]">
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

      {/* Unified Balance & Unshield Strip */}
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

      {/* Bespoke Obsidian Swiss-Print ZK Proof of Income Bearer Certificate */}
      {artifact && (
        <section className="vire-certificate vire-enter overflow-hidden rounded-[14px] text-[#F8F8F6]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone="dark" dot>
                  Stellar Protocol 30 · Selective Disclosure Attestation
                </Tag>
                <span className="font-mono text-[11px] text-[#9A9993]">
                  disclose_recipient · ZK UltraHonk
                </span>
              </div>
              <h3 className="font-editorial mt-2.5 text-[28px] font-normal text-white">
                {verification
                  ? `Verified Income — ${formatUsdc(verification.amount)}`
                  : `Proof of Income — ${artifact.employeeName}`}
              </h3>
              <p className="mt-1 text-xs text-[#A8A7A1]">
                Proved client-side in{" "}
                <span className="font-mono text-white">
                  {(artifact.proveMs / 1000).toFixed(2)}s
                </span>{" "}
                ·{" "}
                <span className="font-mono">
                  {Math.floor(artifact.bundle.proof.replace(/^0x/, "").length / 2).toLocaleString()}{" "}
                  bytes
                </span>{" "}
                · Pinned to <CopyChip value={artifact.txHash} explorerKind="tx" dark />
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="darkGhost" size="sm" onClick={handleCopyBundle}>
                {copiedBundle ? (
                  <>
                    <Check size={13} weight="bold" className="text-[#34D399]" />
                    Copied JSON
                  </>
                ) : (
                  <>
                    <Copy size={13} weight="regular" />
                    Copy bundle
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="emerald"
                size="sm"
                disabled={verifying}
                onClick={handleVerify}
              >
                <ShieldCheck size={14} weight="bold" />
                {verifying ? "Verifying against Stellar RPC…" : "Verify as Landlord / Bank"}
              </Button>
            </div>
          </div>

          <div className="px-6 py-5">
            {verification ? (
              <div className="vire-enter space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] bg-white/[0.05] px-4 py-3.5 shadow-[inset_0_0_0_1px_rgba(52,211,153,0.28)]">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle size={18} weight="fill" className="text-[#34D399]" />
                    <div>
                      <p className="text-xs font-medium text-[#34D399]">
                        Verified Salary Payment
                      </p>
                      <p className="font-mono text-[11px] text-[#A8A7A1]">
                        Verified in {verification.verifyMs} ms against live Protocol 30 ledger #
                        {verification.ledger}
                      </p>
                    </div>
                  </div>
                  <p className="tabular-nums font-mono text-[26px] font-medium text-white">
                    {formatUsdc(verification.amount)}
                  </p>
                </div>

                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {verification.steps.map((s, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 rounded-[7px] bg-white/[0.03] px-3 py-2 font-mono text-[11px] text-[#D4D3CE]"
                    >
                      <Check size={12} weight="bold" className="mt-0.5 shrink-0 text-[#34D399]" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#A8A7A1]">
                <p className="max-w-[60ch] leading-relaxed">
                  Click <strong className="text-white">Verify as Landlord / Bank</strong> to fetch
                  the on-chain transfer event directly from Stellar Testnet RPC, read{" "}
                  {artifact.employeeName}&apos;s on-chain viewing key, validate the pinned VK, and
                  cryptographically verify the UltraHonk proof in WASM.
                </p>
              </div>
            )}

            <div className="mt-4 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setShowRawBundle((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[11px] text-[#A8A7A1] transition-colors hover:text-white"
              >
                <span>{showRawBundle ? "Hide portable proof JSON" : "Inspect portable proof JSON"}</span>
                <CaretDown
                  size={12}
                  weight="bold"
                  className={cn("transition-transform duration-150", showRawBundle && "rotate-180")}
                />
              </button>

              {showRawBundle && (
                <pre className="vire-enter mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-[8px] bg-black/35 p-3.5 font-mono text-[11px] leading-relaxed text-[#D4D3CE]">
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
              )}
            </div>
          </div>
        </section>
      )}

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
    </div>
  );
}
