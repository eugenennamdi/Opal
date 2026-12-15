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
import { formatUsdc, parseUsdc, type TransferEvent } from "@vire/sdk";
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
  inspectorMode,
  onWithdraw,
  onGenerateProofOfIncome,
  onVerifyProofOfIncome,
}: {
  snapshot: WorkspaceSnapshot;
  busy: boolean;
  inspectorMode: boolean;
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
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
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
      {/* Header + Employee Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#141413]/[0.07] pb-6">
        <div className="max-w-[56ch]">
          <p className="text-xs font-medium text-[#7A7974]">
            Employee Portal · {emp.name} ({emp.role})
          </p>
          <h1 className="font-editorial mt-1.5 text-[32px] font-normal text-[#141413] sm:text-[38px]">
            Your salary stays private.
            <br />
            Prove it whenever you need.
          </h1>
        </div>

        <SegmentedControl
          ariaLabel="Switch team member"
          options={employeeOptions}
          value={String(selectedIdx)}
          onChange={(id) => {
            setSelectedIdx(Number(id));
            setArtifact(null);
            setVerification(null);
            setWithdrawError(null);
          }}
        />
      </div>

      {/* Unified Balance & Cash-Out Strip */}
      <section className="vire-surface grid grid-cols-1 divide-y divide-[#141413]/[0.07] md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#7A7974]">Private balance</p>
            <LockSimple size={13} weight="bold" className="text-[#0E6F4E]" />
          </div>
          <p className="tabular-nums mt-2 font-mono text-[26px] font-medium tracking-[-0.03em] text-[#141413]">
            {formatUsdc(emp.totalConfidential)}
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#7A7974]">
            {inspectorMode
              ? "Reconstructed client-side from Stellar Testnet events"
              : "Hidden from coworkers and public ledgers"}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#7A7974]">Public wallet balance</p>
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
            setWithdrawError(null);
            let parsedAmt: bigint;
            try {
              parsedAmt = parseUsdc(withdrawAmount);
            } catch {
              setWithdrawError("Enter a valid dollar amount (e.g. 500).");
              return;
            }
            if (parsedAmt <= 0n) {
              setWithdrawError("Amount must be greater than $0.00.");
              return;
            }
            if (parsedAmt > emp.totalConfidential) {
              setWithdrawError(
                `Exceeds private balance (${formatUsdc(emp.totalConfidential)} available).`,
              );
              return;
            }
            await onWithdraw({ employeeIndex: selectedIdx, amountUsdc: withdrawAmount });
          }}
          className="bg-[#FBFBF9] p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#141413]">Cash out to public wallet</span>
            <button
              type="button"
              disabled={emp.totalConfidential <= 0n}
              onClick={() => {
                setWithdrawAmount((Number(emp.totalConfidential) / 1e7).toFixed(2));
                setWithdrawError(null);
              }}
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
              onChange={(e) => {
                setWithdrawAmount(e.target.value);
                setWithdrawError(null);
              }}
              suffix="USD"
              className="font-mono"
            />
            <Button type="submit" size="md" disabled={busy || emp.totalConfidential <= 0n}>
              Withdraw
            </Button>
          </div>
          {withdrawError ? (
            <p className="mt-2 rounded-[6px] bg-[#FEF3F2] px-2.5 py-1.5 text-[11px] text-[#B42318]">
              {withdrawError}
            </p>
          ) : (
            <p className="mt-2 text-[11px] text-[#7A7974]">
              {inspectorMode
                ? "Auto-merges incoming funds and proves UltraHonk withdrawal in WASM."
                : "Withdraw any amount anytime while keeping the rest private."}
            </p>
          )}
        </form>
      </section>

      {/* Bespoke Obsidian Income Verification Certificate */}
      {artifact && (
        <section className="vire-certificate vire-enter overflow-hidden rounded-[14px] text-[#F8F8F6]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone="dark" dot>
                  Income Verification Certificate
                </Tag>
                {inspectorMode && (
                  <span className="font-mono text-[11px] text-[#9A9993]">
                    disclose_recipient · ZK UltraHonk
                  </span>
                )}
              </div>
              <h3 className="font-editorial mt-2.5 text-[28px] font-normal text-white">
                {verification
                  ? `Verified Income — ${formatUsdc(verification.amount)}`
                  : `Income Proof — ${artifact.employeeName}`}
              </h3>
              <p className="mt-1 text-xs text-[#A8A7A1]">
                Generated in{" "}
                <span className="font-mono text-white">
                  {(artifact.proveMs / 1000).toFixed(2)}s
                </span>{" "}
                · Pinned to live Stellar payment <CopyChip value={artifact.txHash} explorerKind="tx" dark />
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="darkGhost" size="sm" onClick={handleCopyBundle}>
                {copiedBundle ? (
                  <>
                    <Check size={13} weight="bold" className="text-[#34D399]" />
                    Copied proof
                  </>
                ) : (
                  <>
                    <Copy size={13} weight="regular" />
                    Copy proof JSON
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
                {verifying ? "Verifying on Stellar…" : "Verify as Bank or Landlord"}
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
                      <p className="text-[11px] text-[#A8A7A1]">
                        Confirmed directly against Stellar Testnet (Ledger #{verification.ledger}) in{" "}
                        {verification.verifyMs} ms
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
              <p className="max-w-[62ch] text-xs leading-relaxed text-[#A8A7A1]">
                Hand this proof to any landlord, mortgage lender, or visa officer. Click{" "}
                <strong className="text-white">Verify as Bank or Landlord</strong> to test
                third-party verification directly against Stellar—proving this exact paycheck
                without revealing your total savings or anyone else&apos;s salary.
              </p>
            )}

            <div className="mt-4 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setShowRawBundle((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[11px] text-[#A8A7A1] transition-colors hover:text-white"
              >
                <span>
                  {showRawBundle ? "Hide cryptographic proof JSON" : "Inspect cryptographic proof JSON"}
                </span>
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

      {/* Private Paychecks List */}
      <section className="vire-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141413]/[0.07] px-6 py-4">
          <div>
            <div className="flex items-baseline gap-2">
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                Private paychecks received
              </h2>
              <span className="font-mono text-xs text-[#7A7974]">{myPayouts.length}</span>
            </div>
            <p className="mt-0.5 text-xs text-[#7A7974]">
              Need to prove your income to a landlord or bank? Generate a verified Income Letter for
              any paycheck below.
            </p>
          </div>
          {inspectorMode && <Tag tone="neutral">disclose_recipient · ZK</Tag>}
        </div>

        <div className="divide-y divide-[#141413]/[0.06]">
          {myPayouts.length === 0 ? (
            <div className="px-6 py-9 text-center text-xs text-[#7A7974]">
              No private paychecks received yet for {emp.name}. Run a private payout from{" "}
              <span className="font-medium text-[#141413]">Overview</span> to see it appear here.
            </div>
          ) : (
            myPayouts.map((entry) => {
              const myAmount = emp.paycheckAmounts[entry.cursor];
              return (
                <div
                  key={entry.cursor}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors duration-150 hover:bg-[#FAF9F6]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {myAmount !== undefined && (
                        <span className="tabular-nums font-mono text-[14px] font-semibold text-[#141413]">
                          {formatUsdc(myAmount)}
                        </span>
                      )}
                      <Tag tone="crimson">Hidden publicly</Tag>
                      <span className="text-xs font-medium text-[#52514D]">
                        Payroll from Meridian Labs
                      </span>
                      {inspectorMode && (
                        <span className="font-mono text-[11px] text-[#7A7974]">
                          Ledger #{entry.ledger}
                        </span>
                      )}
                      <CopyChip value={entry.txHash} explorerKind="tx" />
                    </div>
                    {inspectorMode && (
                      <p className="mt-1.5 font-mono text-[11px] text-[#7A7974]">
                        v_tilde {entry.publicView.encryptedAmountHex.slice(0, 28)}…
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => handleGenerate(entry.rawEvent as TransferEvent)}
                  >
                    <Certificate size={14} weight="bold" />
                    Verify my income
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
