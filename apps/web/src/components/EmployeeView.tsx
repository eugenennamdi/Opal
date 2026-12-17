import React, { useMemo, useState } from "react";
import {
  CaretDown,
  Certificate,
  Check,
  CheckCircle,
  Copy,
  LockSimple,
  ShieldCheck,
  ShieldWarning,
  WarningCircle,
} from "@phosphor-icons/react";
import { formatUsdc, parseUsdc, type TransferEvent } from "@opal/sdk";
import type { ProofOfIncomeArtifact, WorkspaceSnapshot } from "../lib/opal-runtime";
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
  onVerifyExternalProof,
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
  onVerifyExternalProof: (rawJson: string) => Promise<{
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

  // Independent third-party proof verifier (Bank / Landlord portal)
  const [verifierOpen, setVerifierOpen] = useState(false);
  const [extJson, setExtJson] = useState("");
  const [extVerifying, setExtVerifying] = useState(false);
  const [extTamperNotice, setExtTamperNotice] = useState<string | null>(null);
  const [extResult, setExtResult] = useState<{
    amount: bigint;
    verifyMs: number;
    eventTxHash: string;
    ledger: number;
    steps: string[];
  } | null>(null);
  const [extError, setExtError] = useState<string | null>(null);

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
        JSON.stringify(
          {
            request: artifact.request,
            bundle: artifact.bundle,
            verifierSecretHex: artifact.verifierSecretHex,
          },
          null,
          2,
        ),
      );
      setCopiedBundle(true);
      setTimeout(() => setCopiedBundle(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleLoadLatestIntoVerifier = () => {
    if (!artifact) return;
    setExtJson(
      JSON.stringify(
        {
          request: artifact.request,
          bundle: artifact.bundle,
          verifierSecretHex: artifact.verifierSecretHex,
        },
        null,
        2,
      ),
    );
    setExtResult(null);
    setExtError(null);
    setExtTamperNotice(null);
  };

  const handleTamperProofByte = () => {
    setExtResult(null);
    setExtError(null);
    try {
      const parsed = JSON.parse(extJson) as { bundle?: { proof?: string } };
      const proof = parsed?.bundle?.proof;
      if (typeof proof !== "string" || proof.length < 16) {
        setExtError("Load or paste a valid proof JSON containing bundle.proof first.");
        return;
      }
      const prefixLen = proof.startsWith("0x") || proof.startsWith("0X") ? 2 : 0;
      const flipIdx = Math.min(prefixLen + 100, proof.length - 2);
      const original = proof[flipIdx]!;
      const mutated = original.toLowerCase() === "a" ? "b" : "a";
      parsed.bundle!.proof = proof.slice(0, flipIdx) + mutated + proof.slice(flipIdx + 1);
      setExtJson(JSON.stringify(parsed, null, 2));
      setExtTamperNotice(
        `Mutated 1 hex nibble at byte offset ${Math.floor((flipIdx - prefixLen) / 2)} of the UltraHonk proof. Click Verify to test real cryptographic forgery rejection.`,
      );
    } catch {
      setExtError("Could not parse proof JSON to tamper with.");
    }
  };

  const handleVerifyExternal = async () => {
    if (!extJson.trim()) return;
    setExtVerifying(true);
    setExtResult(null);
    setExtError(null);
    try {
      const res = await onVerifyExternalProof(extJson);
      setExtResult(res);
    } catch (err) {
      setExtError(String((err as Error)?.message ?? err));
    } finally {
      setExtVerifying(false);
    }
  };

  return (
    <div className="opal-stagger space-y-7">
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
      <section className="opal-surface grid grid-cols-1 divide-y divide-[#141413]/[0.07] md:grid-cols-3 md:divide-x md:divide-y-0">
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
              className="opal-press cursor-pointer rounded-[5px] bg-[#EFECE6] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-[#52514D] hover:bg-[#E4E1DA] hover:text-[#141413] disabled:opacity-40"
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

      {/* Bespoke Obsidian Proof of Income Certificate */}
      {artifact && (
        <section className="opal-certificate opal-enter overflow-hidden rounded-[14px] text-[#F8F8F6]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone="dark" dot>
                  Opal Proof of Income Certificate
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
              <div className="opal-enter space-y-4">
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
                <pre className="opal-enter mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-[8px] bg-black/35 p-3.5 font-mono text-[11px] leading-relaxed text-[#D4D3CE]">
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
      <section className="opal-surface overflow-hidden">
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

      {/* Independent Third-Party Proof Verifier (Bank / Landlord) */}
      <section className="opal-surface overflow-hidden">
        <button
          type="button"
          onClick={() => setVerifierOpen((v) => !v)}
          aria-expanded={verifierOpen}
          className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-4 text-left transition-colors duration-150 hover:bg-[#FAF9F6]"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck size={15} weight="bold" className="shrink-0 text-[#0E6F4E]" />
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                Independent Proof Verifier (Bank / Landlord)
              </h2>
              {inspectorMode && <Tag tone="neutral">Pinned VK · Testnet RPC</Tag>}
            </div>
            <p className="mt-0.5 text-xs text-[#7A7974]">
              Paste any Opal Proof of Income JSON to independently verify a paycheck—or tamper 1
              byte to confirm UltraHonk rejects forged proofs.
            </p>
          </div>
          <CaretDown
            size={14}
            weight="bold"
            className={cn(
              "shrink-0 text-[#7A7974] transition-transform duration-150",
              verifierOpen && "rotate-180",
            )}
          />
        </button>

        {verifierOpen && (
          <div className="opal-enter space-y-4 border-t border-[#141413]/[0.07] bg-[#FBFBF9] px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#52514D]">
                Proof of Income JSON bundle
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {artifact && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleLoadLatestIntoVerifier}
                  >
                    Load latest proof
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!extJson.trim() || extVerifying}
                  onClick={handleTamperProofByte}
                >
                  <ShieldWarning size={13} weight="bold" />
                  Tamper 1 byte (test forgery)
                </Button>
              </div>
            </div>

            <textarea
              rows={5}
              value={extJson}
              onChange={(e) => {
                setExtJson(e.target.value);
                setExtTamperNotice(null);
                setExtResult(null);
                setExtError(null);
              }}
              placeholder='Paste copied Proof of Income JSON here ({ "request": ..., "bundle": ..., "verifierSecretHex": ... })'
              className="w-full rounded-[8px] bg-white p-3 font-mono text-[11.5px] leading-relaxed text-[#141413] placeholder:text-[#9A9993] shadow-[inset_0_0_0_1px_rgba(20,20,19,0.1)] focus:shadow-[inset_0_0_0_1.5px_rgba(20,20,19,0.65)] focus:outline-none"
            />

            {extTamperNotice && (
              <div className="flex items-start gap-2 rounded-[8px] border border-[#9A5B13]/20 bg-[#FDF5E7] px-3.5 py-2.5 text-xs text-[#9A5B13]">
                <WarningCircle size={15} weight="bold" className="mt-0.5 shrink-0" />
                <span>{extTamperNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="emerald"
                size="md"
                disabled={!extJson.trim() || extVerifying}
                onClick={handleVerifyExternal}
              >
                <ShieldCheck size={14} weight="bold" />
                {extVerifying
                  ? "Verifying proof against Stellar Testnet…"
                  : "Verify against Stellar Testnet"}
              </Button>
              {!artifact && !extJson.trim() && (
                <span className="text-[11.5px] text-[#7A7974]">
                  Tip: click <strong>Verify my income</strong> on any paycheck above, then click{" "}
                  <strong>Load latest proof</strong>.
                </span>
              )}
            </div>

            {extResult && (
              <div className="opal-enter space-y-3 rounded-[10px] border border-[#0E6F4E]/20 bg-[#EAF5F0]/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle size={18} weight="fill" className="text-[#0E6F4E]" />
                    <div>
                      <p className="text-xs font-semibold text-[#0E6F4E]">
                        Independent Verification Passed
                      </p>
                      <p className="text-[11px] text-[#52514D]">
                        Pinned to Stellar Testnet Ledger #{extResult.ledger} · Verified in{" "}
                        {extResult.verifyMs} ms
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <CopyChip value={extResult.eventTxHash} explorerKind="tx" />
                    <span className="tabular-nums font-mono text-[20px] font-semibold text-[#141413]">
                      {formatUsdc(extResult.amount)}
                    </span>
                  </div>
                </div>
                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {extResult.steps.map((s, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-1.5 rounded-[6px] bg-white/80 px-2.5 py-1.5 font-mono text-[10.5px] text-[#2F2F2C]"
                    >
                      <Check size={11} weight="bold" className="mt-0.5 shrink-0 text-[#0E6F4E]" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {extError && (
              <div
                role="alert"
                className="opal-enter flex items-start gap-2.5 rounded-[10px] border border-[#B42318]/25 bg-[#FEF3F2] p-4 text-xs text-[#B42318]"
              >
                <ShieldWarning size={17} weight="fill" className="mt-0.5 shrink-0" />
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold">
                    Proof Rejected — Cryptographic Verification Failed
                  </p>
                  <p className="font-mono text-[11px] break-words text-[#912018]">{extError}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
