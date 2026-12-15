import React, { useState } from "react";
import { ArrowUpRight, CheckCircle } from "@phosphor-icons/react";
import { encodeInvoiceAddress, formatUsdc } from "@vire/sdk";
import type { WorkspaceSnapshot } from "../lib/vire-runtime";
import { Button, CopyChip, FieldLabel, Input, Tag } from "./ui/primitives";

export function CustomerView({
  snapshot,
  busy,
  onPayInvoice,
}: {
  snapshot: WorkspaceSnapshot;
  busy: boolean;
  onPayInvoice: (p: {
    invoiceId: bigint;
    amountUsdc: string;
    rail: "raw_sac" | "hosted";
  }) => Promise<void>;
}) {
  const [adHocId, setAdHocId] = useState("9042");
  const [adHocAmount, setAdHocAmount] = useState("1500");

  const validAdHocId = /^\d+$/.test(adHocId) && BigInt(adHocId) > 0n ? BigInt(adHocId) : 9042n;
  const previewWAddr = encodeInvoiceAddress(snapshot.deployment.contracts.vault, validAdHocId);

  const openInvoices = snapshot.invoices.filter((i) => i.status === "OPEN" || i.status === "PARTIAL");
  const settledInvoices = snapshot.invoices.filter((i) => i.status === "PAID").slice(0, 6);

  return (
    <div className="vire-stagger space-y-8">
      {/* Editorial Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#141413]/[0.07] pb-6">
        <div className="max-w-[60ch]">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#7A7974]">
            {snapshot.deployment.sandbox.customer.name} · Customer checkout
          </p>
          <h1 className="font-editorial mt-2 text-[34px] font-normal text-[#141413] sm:text-[42px]">
            One contract, a million invoice addresses.
          </h1>
        </div>

        <div className="vire-surface flex items-center gap-3 px-4 py-2.5">
          <div className="text-right">
            <p className="text-[11px] font-medium text-[#7A7974]">Customer balance</p>
            <p className="tabular-nums font-mono text-[15px] font-medium text-[#141413]">
              {formatUsdc(snapshot.customerPublicBalance)}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive CAP-84 W-Address Composer */}
      <section className="vire-surface overflow-hidden">
        <div className="border-b border-[#141413]/[0.07] px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
                CAP-84 muxed contract address derivation
              </h2>
              <p className="mt-0.5 max-w-[65ch] text-xs text-[#7A7974]">
                Each invoice combines Meridian Labs&apos; single vault{" "}
                <code className="font-mono text-[#52514D]">C…</code> with a 64-bit ID into a
                native Protocol 30 <code className="font-mono text-[#52514D]">W…</code> address.
                Customers pay from any standard Stellar wallet.
              </p>
            </div>
            <Tag tone="neutral">Protocol 30 · CAP-84</Tag>
          </div>
        </div>

        {/* Visual Equation Bar */}
        <div className="grid grid-cols-1 divide-y divide-[#141413]/[0.07] md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-5">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
              Base vault contract
            </p>
            <div className="mt-2">
              <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
            </div>
          </div>

          <div className="p-5">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#7A7974]">
              + 64-bit invoice ID
            </p>
            <p className="tabular-nums mt-2 font-mono text-[15px] font-medium text-[#141413]">
              #{validAdHocId.toString()}
            </p>
          </div>

          <div className="bg-[#FAF9F6] p-5">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#0E6F4E]">
              = Derived W-address
            </p>
            <div className="mt-2">
              <CopyChip
                value={previewWAddr}
                display={`${previewWAddr.slice(0, 12)}…${previewWAddr.slice(-8)}`}
              />
            </div>
          </div>
        </div>

        {/* Direct Ad-Hoc Raw W-SAC Settlement Bar */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onPayInvoice({
              invoiceId: validAdHocId,
              amountUsdc: adHocAmount,
              rail: "raw_sac",
            });
          }}
          className="flex flex-wrap items-end gap-3 border-t border-[#141413]/[0.07] bg-[#FBFBF9] px-6 py-4"
        >
          <div className="w-36">
            <FieldLabel>Invoice ID (u64)</FieldLabel>
            <Input
              type="number"
              min={1}
              value={adHocId}
              onChange={(e) => setAdHocId(e.target.value)}
              className="font-mono"
            />
          </div>

          <div className="w-44">
            <FieldLabel>Amount</FieldLabel>
            <Input
              type="text"
              value={adHocAmount}
              onChange={(e) => setAdHocAmount(e.target.value)}
              suffix="vUSDC"
              className="font-mono"
            />
          </div>

          <Button type="submit" disabled={busy} size="md">
            Send raw SAC to W_{validAdHocId.toString()}
            <ArrowUpRight size={14} weight="bold" />
          </Button>

          <p className="text-[11.5px] text-[#7A7974]">
            Requires zero prior on-chain setup; vault reconciles live SAC balance.
          </p>
        </form>
      </section>

      {/* Open Payable Invoices */}
      <section className="vire-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141413]/[0.07] px-6 py-4">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
              Open invoices payable
            </h2>
            <span className="font-mono text-xs text-[#7A7974]">{openInvoices.length}</span>
          </div>
          <span className="text-[11.5px] text-[#7A7974]">
            Choose universal raw SAC transfer or expiry-checked hosted vault
          </span>
        </div>

        {openInvoices.length === 0 ? (
          <div className="px-6 py-9 text-center text-xs text-[#7A7974]">
            All numbered invoices are settled. Issue a new invoice under{" "}
            <span className="font-medium text-[#141413]">Treasury</span>, or test an ad-hoc raw{" "}
            <code className="font-mono text-[#52514D]">W…</code> deposit above.
          </div>
        ) : (
          <div className="divide-y divide-[#141413]/[0.06]">
            {openInvoices.map((inv) => {
              const remaining = inv.expectedAmount - inv.effectivePaidAmount;
              const remainingStr = (Number(remaining) / 1e7).toFixed(2);
              return (
                <div
                  key={inv.id.toString()}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-medium text-[#141413]">
                        #{inv.id.toString()}
                      </span>
                      <span className="text-[13.5px] font-medium text-[#141413]">
                        {inv.memoLabel}
                      </span>
                      <Tag tone="amber" dot>
                        Due {formatUsdc(remaining)}
                      </Tag>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#7A7974]">
                      <span>W-address</span>
                      <CopyChip
                        value={inv.muxedAddress}
                        display={`${inv.muxedAddress.slice(0, 12)}…${inv.muxedAddress.slice(-8)}`}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        onPayInvoice({ invoiceId: inv.id, amountUsdc: remainingStr, rail: "raw_sac" })
                      }
                    >
                      Pay via raw SAC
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
                      Pay via hosted vault
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Settled Receipts */}
      <section className="vire-surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#141413]/[0.07] px-6 py-4">
          <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-[#141413]">
            Settled payment receipts
          </h2>
          <span className="font-mono text-xs text-[#7A7974]">{settledInvoices.length} shown</span>
        </div>

        <div className="divide-y divide-[#141413]/[0.06]">
          {settledInvoices.map((inv) => (
            <div
              key={inv.id.toString()}
              className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-xs transition-colors duration-150 hover:bg-[#FAF9F6]"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <CheckCircle size={15} weight="fill" className="text-[#0E6F4E]" />
                <span className="font-mono font-medium text-[#141413]">#{inv.id.toString()}</span>
                <span className="text-[#2F2F2C]">{inv.memoLabel}</span>
                <span className="text-[11px] text-[#7A7974]">
                  · {inv.rail === "RAW_SAC_W" ? "Raw W-SAC" : "Hosted vault"}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="tabular-nums font-mono text-[13px] font-medium text-[#141413]">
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
