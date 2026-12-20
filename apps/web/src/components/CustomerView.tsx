import React, { useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, CheckCircle } from "@phosphor-icons/react";
import { encodeInvoiceAddress, formatUsdc, formatUsdcInput, parseUsdc } from "@opal/sdk";
import { isVerificationDeposit, type WorkspaceSnapshot } from "../lib/opal-runtime";
import { Button, CopyChip, FieldLabel, Input, Tag } from "./ui/primitives";

function formatDueCountdown(dueAt: number): string | null {
  if (!dueAt || dueAt <= 0) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  const diffSec = dueAt - nowSec;
  if (diffSec <= 0) return "Past due";
  const days = Math.ceil(diffSec / 86400);
  return days <= 1 ? "Due today" : `Due in ${days}d`;
}

export function CustomerView({
  snapshot,
  busy,
  inspectorMode,
  onPayInvoice,
  onCreateNewInvoice,
}: {
  snapshot: WorkspaceSnapshot;
  busy: boolean;
  inspectorMode: boolean;
  onPayInvoice: (p: {
    invoiceId: bigint;
    amountUsdc: string;
    rail: "raw_sac" | "hosted";
  }) => Promise<void>;
  onCreateNewInvoice: () => void;
}) {
  const [adHocId, setAdHocId] = useState("9042");
  const [adHocAmount, setAdHocAmount] = useState("1500");
  const [adHocError, setAdHocError] = useState<string | null>(null);

  const validAdHocId = /^\d+$/.test(adHocId) && BigInt(adHocId) > 0n ? BigInt(adHocId) : 9042n;
  const previewWAddr = encodeInvoiceAddress(snapshot.deployment.contracts.vault, validAdHocId);

  const openInvoices = snapshot.invoices.filter((i) => i.status === "OPEN" || i.status === "PARTIAL");
  const settledInvoices = useMemo(
    () =>
      snapshot.invoices
        .filter((i) => i.status === "PAID" && (inspectorMode || !isVerificationDeposit(i)))
        .slice(0, 6),
    [snapshot.invoices, inspectorMode],
  );

  return (
    <div className="opal-stagger space-y-7">
      {/* Sculpted Workspace Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#0B0D11]/[0.07] pb-6">
        <div className="max-w-[58ch]">
          <p className="text-xs font-medium text-[#667085]">
            Client View · {snapshot.deployment.sandbox.customer.name}
          </p>
          <h1 className="font-display mt-1.5 text-[30px] text-[#0B0D11] sm:text-[36px]">
            Pay any invoice from any wallet.
          </h1>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-xs font-medium text-[#667085]">Client wallet balance</p>
          <p className="tabular-nums mt-1 font-mono text-[24px] font-medium leading-none text-[#0B0D11]">
            {formatUsdc(snapshot.customerPublicBalance)}
          </p>
        </div>
      </div>

      {/* Open Payable Invoices */}
      <section className="opal-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0B0D11]/[0.07] px-6 py-4">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#0B0D11]">
              Open invoices from Meridian Labs
            </h2>
            <span className="font-mono text-xs text-[#667085]">{openInvoices.length}</span>
          </div>
          <span className="text-xs text-[#667085]">
            Pay directly from a wallet or use hosted checkout
          </span>
        </div>

        {openInvoices.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-9 text-center text-xs text-[#667085]">
            <p className="max-w-[52ch]">
              All issued invoices are paid. Issue a fresh client invoice in Opal Treasury, or send a
              direct deposit to any invoice number below.
            </p>
            <Button type="button" variant="secondary" size="sm" onClick={onCreateNewInvoice}>
              Create new client invoice
              <ArrowRight size={12} weight="bold" />
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-[#0B0D11]/[0.06]">
            {openInvoices.map((inv) => {
              const remaining = inv.expectedAmount - inv.effectivePaidAmount;
              const remainingStr = formatUsdcInput(remaining);
              const dueLabel = formatDueCountdown(inv.dueAt);
              return (
                <div
                  key={inv.id.toString()}
                  className="flex flex-col gap-3.5 px-5 py-4 sm:px-6 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium text-[#0B0D11]">
                        #{inv.id.toString()}
                      </span>
                      <span className="text-[13.5px] font-medium text-[#0B0D11]">
                        {inv.memoLabel}
                      </span>
                      <Tag tone="amber" dot>
                        Due {formatUsdc(remaining)}
                      </Tag>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#667085]">
                      <span>Unique deposit address</span>
                      <CopyChip
                        value={inv.muxedAddress}
                        display={`${inv.muxedAddress.slice(0, 12)}…${inv.muxedAddress.slice(-8)}`}
                      />
                      {dueLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#B45309]">{dueLabel}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        onPayInvoice({ invoiceId: inv.id, amountUsdc: remainingStr, rail: "raw_sac" })
                      }
                    >
                      {inspectorMode ? "Raw W-SAC transfer" : "Pay from wallet"}
                    </Button>
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        onPayInvoice({ invoiceId: inv.id, amountUsdc: remainingStr, rail: "hosted" })
                      }
                    >
                      Pay invoice online
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Direct Deposit Address Generator */}
      <section className="opal-surface overflow-hidden">
        <div className="border-b border-[#0B0D11]/[0.07] px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#0B0D11]">
                {inspectorMode
                  ? "Protocol 30 CAP-84 muxed contract address derivation"
                  : "Instant unique deposit address per invoice"}
              </h2>
              <p className="mt-0.5 max-w-[65ch] text-xs text-[#667085]">
                {inspectorMode
                  ? "Combines Meridian Labs' single OpalTreasuryVault (C…) with any 64-bit invoice ID into a native CAP-84 W… deposit address."
                  : "Type any invoice number to see its unique payment address. Funds route automatically into Opal Treasury with instant reconciliation."}
              </p>
            </div>
            {inspectorMode && <Tag tone="neutral">Protocol 30 · CAP-84</Tag>}
          </div>
        </div>

        {/* Clean Visual Address Derivation */}
        <div className="grid grid-cols-1 divide-y divide-[#0B0D11]/[0.07] md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-5">
            <p className="text-[11px] font-medium text-[#667085]">
              {inspectorMode ? "Base vault contract (C…)" : "Business account"}
            </p>
            <div className="mt-2">
              <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
            </div>
          </div>

          <div className="p-5">
            <p className="text-[11px] font-medium text-[#667085]">+ Invoice number</p>
            <p className="tabular-nums mt-2 font-mono text-[15px] font-medium text-[#0B0D11]">
              #{validAdHocId.toString()}
            </p>
          </div>

          <div className="bg-[#EDF7F6]/65 p-5">
            <p className="text-[11px] font-medium text-[#0A6B63]">
              {inspectorMode ? "= Derived CAP-84 W-address" : "= Unique deposit address"}
            </p>
            <div className="mt-2">
              <CopyChip
                value={previewWAddr}
                display={`${previewWAddr.slice(0, 12)}…${previewWAddr.slice(-8)}`}
              />
            </div>
          </div>
        </div>

        {/* Test Direct Transfer Bar */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setAdHocError(null);
            let parsedAmt: bigint;
            try {
              parsedAmt = parseUsdc(adHocAmount);
            } catch {
              setAdHocError("Enter a valid dollar amount (e.g. 1500).");
              return;
            }
            if (parsedAmt <= 0n) {
              setAdHocError("Payment amount must be greater than $0.00.");
              return;
            }
            if (parsedAmt > snapshot.customerPublicBalance) {
              setAdHocError(
                `Exceeds client balance (${formatUsdc(snapshot.customerPublicBalance)} available).`,
              );
              return;
            }
            await onPayInvoice({
              invoiceId: validAdHocId,
              amountUsdc: adHocAmount,
              rail: "raw_sac",
            });
          }}
          className="space-y-3 border-t border-[#0B0D11]/[0.07] bg-[#F7F9FB] px-6 py-4"
        >
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-36">
              <FieldLabel>Invoice #</FieldLabel>
              <Input
                type="number"
                min={1}
                value={adHocId}
                onChange={(e) => {
                  setAdHocId(e.target.value);
                  setAdHocError(null);
                }}
                className="font-mono"
              />
            </div>

            <div className="w-44">
              <FieldLabel>Amount</FieldLabel>
              <Input
                type="text"
                value={adHocAmount}
                onChange={(e) => {
                  setAdHocAmount(e.target.value);
                  setAdHocError(null);
                }}
                suffix="USD"
                className="font-mono"
              />
            </div>

            <Button type="submit" disabled={busy} size="md">
              Send test payment to #{validAdHocId.toString()}
              <ArrowUpRight size={14} weight="bold" />
            </Button>
          </div>
          {adHocError && (
            <p className="rounded-[8px] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
              {adHocError}
            </p>
          )}
        </form>
      </section>

      {/* Paid Receipts */}
      <section className="opal-surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#0B0D11]/[0.07] px-6 py-4">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#0B0D11]">
            Paid invoice receipts
          </h2>
          <span className="font-mono text-xs text-[#667085]">{settledInvoices.length}</span>
        </div>

        <div className="divide-y divide-[#0B0D11]/[0.06]">
          {settledInvoices.map((inv) => (
            <div
              key={inv.id.toString()}
              className="flex flex-col gap-2.5 px-5 py-3.5 text-xs transition-colors duration-150 hover:bg-[#F7F9FB] sm:flex-row sm:items-center sm:justify-between sm:px-6"
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                <CheckCircle size={15} weight="fill" className="shrink-0 text-[#0A6B63]" />
                <span className="font-mono font-medium text-[#0B0D11]">#{inv.id.toString()}</span>
                <span className="min-w-0 truncate text-[#344054]">{inv.memoLabel}</span>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="tabular-nums font-mono text-[13px] font-medium text-[#0B0D11]">
                  {formatUsdc(inv.effectivePaidAmount)}
                </span>
                {inv.txHashes[0] && <CopyChip value={inv.txHashes[0]} explorerKind="tx" />}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
