import React, { useState } from "react";
import { ArrowUpRight, CheckCircle, Wallet } from "@phosphor-icons/react";
import { encodeInvoiceAddress, formatUsdc } from "@vire/sdk";
import type { WorkspaceSnapshot } from "../lib/vire-runtime";
import { Badge, CopyChip } from "./UiPrimitives";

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
    <div className="animate-enter space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EAEAEA] pb-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
            Customer Checkout · {snapshot.deployment.sandbox.customer.name}
          </p>
          <h1 className="font-editorial mt-1.5 text-3xl font-medium text-[#111111] sm:text-4xl">
            One contract, a million invoice addresses.
          </h1>
        </div>
        <div className="vire-card flex items-center gap-3 px-4 py-2.5">
          <Wallet size={16} weight="bold" className="text-[#787774]" />
          <div className="text-right">
            <p className="text-[11px] text-[#787774]">Customer vUSDC Balance</p>
            <p className="tabular-nums font-mono text-sm font-semibold text-[#111111]">
              {formatUsdc(snapshot.customerPublicBalance)}
            </p>
          </div>
        </div>
      </div>

      {/* CAP-84 W-Address Anatomy Inspector */}
      <div className="vire-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#111111]">
              Protocol 30 CAP-84 Muxed Contract Address Anatomy
            </h2>
            <p className="mt-0.5 text-xs text-[#787774]">
              Every customer invoice gets its own <code className="font-mono">W…</code> address
              combining Meridian&apos;s single vault contract <code className="font-mono">C…</code>{" "}
              and a 64-bit invoice ID. Customers never need ZK wallets or custom contract ABIs.
            </p>
          </div>
          <Badge tone="blue">CAP-84 Standard</Badge>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-[8px] border border-[#EAEAEA] bg-[#F7F6F3] p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#787774]">
              Base Vault Contract (C...)
            </p>
            <div className="mt-1.5">
              <CopyChip value={snapshot.deployment.contracts.vault} explorerKind="contract" />
            </div>
          </div>
          <div className="rounded-[8px] border border-[#EAEAEA] bg-[#F7F6F3] p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#787774]">
              + 64-Bit Invoice ID (u64)
            </p>
            <p className="mt-1.5 font-mono text-sm font-semibold text-[#111111]">
              #{validAdHocId.toString()}
            </p>
          </div>
          <div className="rounded-[8px] border border-[#C5E3F8] bg-[#E1F3FE]/50 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#1F6C9F]">
              = CAP-84 Muxed Address (W...)
            </p>
            <div className="mt-1.5">
              <CopyChip
                value={previewWAddr}
                display={`${previewWAddr.slice(0, 12)}…${previewWAddr.slice(-8)}`}
              />
            </div>
          </div>
        </div>

        {/* Ad-Hoc Raw W-Address Payment */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onPayInvoice({
              invoiceId: validAdHocId,
              amountUsdc: adHocAmount,
              rail: "raw_sac",
            });
          }}
          className="mt-4 flex flex-wrap items-end gap-3 border-t border-[#EAEAEA] pt-4"
        >
          <label className="w-36 text-xs font-medium text-[#4A4A47]">
            Any u64 ID
            <input
              type="number"
              min={1}
              value={adHocId}
              onChange={(e) => setAdHocId(e.target.value)}
              className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 font-mono text-xs text-[#111111]"
            />
          </label>
          <label className="w-40 text-xs font-medium text-[#4A4A47]">
            Amount (vUSDC)
            <input
              type="text"
              value={adHocAmount}
              onChange={(e) => setAdHocAmount(e.target.value)}
              className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 font-mono text-xs text-[#111111]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="vire-btn-primary inline-flex items-center gap-1.5 px-4 py-2"
          >
            <ArrowUpRight size={14} weight="bold" />
            Send Raw SAC Transfer to W_{validAdHocId.toString()}
          </button>
          <p className="text-xs text-[#787774]">
            Proves zero prior on-chain invoice setup is required—vault reconciles live SAC balance.
          </p>
        </form>
      </div>

      {/* Open Invoices from Meridian Labs */}
      <div className="vire-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EAEAEA] px-6 py-4">
          <h3 className="text-sm font-semibold text-[#111111]">
            Open Invoices Payable ({openInvoices.length})
          </h3>
          <span className="text-xs text-[#787774]">
            Choose raw universal wallet rail OR hosted expiry-checked vault rail
          </span>
        </div>

        {openInvoices.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-[#787774]">
            All numbered invoices are settled. Switch to{" "}
            <strong className="text-[#111111]">Company Treasury</strong> to issue a new invoice, or
            use the ad-hoc <code className="font-mono">W…</code> deposit tool above.
          </div>
        ) : (
          <div className="divide-y divide-[#EAEAEA]">
            {openInvoices.map((inv) => {
              const remaining = inv.expectedAmount - inv.effectivePaidAmount;
              const remainingStr = (Number(remaining) / 1e7).toFixed(2);
              return (
                <div
                  key={inv.id.toString()}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#111111]">
                        Invoice #{inv.id.toString()}
                      </span>
                      <span className="text-sm font-medium text-[#111111]">{inv.memoLabel}</span>
                      <Badge tone="yellow">Due {formatUsdc(remaining)}</Badge>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-xs text-[#787774]">W-Address:</span>
                      <CopyChip
                        value={inv.muxedAddress}
                        display={`${inv.muxedAddress.slice(0, 12)}…${inv.muxedAddress.slice(-8)}`}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onPayInvoice({ invoiceId: inv.id, amountUsdc: remainingStr, rail: "raw_sac" })
                      }
                      className="vire-btn-secondary px-3 py-2 text-xs"
                    >
                      Pay via Raw SAC (W...)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onPayInvoice({ invoiceId: inv.id, amountUsdc: remainingStr, rail: "hosted" })
                      }
                      className="vire-btn-primary px-3 py-2 text-xs"
                    >
                      Pay via Hosted Vault
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Settled Receipts */}
      <div className="vire-card overflow-hidden">
        <div className="border-b border-[#EAEAEA] px-6 py-4">
          <h3 className="text-sm font-semibold text-[#111111]">Settled Payment Receipts</h3>
        </div>
        <div className="divide-y divide-[#EAEAEA]">
          {settledInvoices.map((inv) => (
            <div
              key={inv.id.toString()}
              className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle size={15} weight="fill" className="text-[#346538]" />
                <span className="font-mono font-semibold text-[#111111]">#{inv.id.toString()}</span>
                <span className="text-[#4A4A47]">{inv.memoLabel}</span>
                <Badge tone={inv.rail === "RAW_SAC_W" ? "blue" : "neutral"}>
                  {inv.rail === "RAW_SAC_W" ? "Raw W-SAC" : "Hosted Vault"}
                </Badge>
              </div>
              <div className="flex items-center gap-3">
                <span className="tabular-nums font-mono font-semibold text-[#111111]">
                  {formatUsdc(inv.effectivePaidAmount)}
                </span>
                {inv.txHashes[0] && <CopyChip value={inv.txHashes[0]} explorerKind="tx" />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
