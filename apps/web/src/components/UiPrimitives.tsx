import React, { useState } from "react";
import { ArrowSquareOut, Check, Copy } from "@phosphor-icons/react";
import { STELLAR_TESTNET } from "@vire/sdk";

export type BadgeTone = "neutral" | "green" | "blue" | "yellow" | "red";

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral: "bg-[#F2F1EE] text-[#4A4A47] border-[#E5E4DF]",
  green: "bg-[#EDF3EC] text-[#346538] border-[#D4E4D2]",
  blue: "bg-[#E1F3FE] text-[#1F6C9F] border-[#C5E3F8]",
  yellow: "bg-[#FBF3DB] text-[#956400] border-[#EFE0B0]",
  red: "bg-[#FDEBEC] text-[#9F2F2D] border-[#F6CFD1]",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.05em] ${TONE_STYLES[tone]}`}
    >
      {children}
    </span>
  );
}

export function truncateMid(value: string, head = 6, tail = 5): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function CopyChip({
  value,
  display,
  explorerKind,
}: {
  value: string;
  display?: string;
  explorerKind?: "tx" | "contract" | "account";
}) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const explorerHref =
    explorerKind === "tx"
      ? `${STELLAR_TESTNET.explorerBaseUrl}/tx/${value}`
      : explorerKind === "contract"
        ? `${STELLAR_TESTNET.explorerBaseUrl}/contract/${value}`
        : explorerKind === "account"
          ? `${STELLAR_TESTNET.explorerBaseUrl}/account/${value}`
          : undefined;

  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs text-[#4A4A47]">
      <button
        type="button"
        onClick={onCopy}
        title={`Copy ${value}`}
        className="inline-flex items-center gap-1 rounded border border-[#EAEAEA] bg-[#F7F6F3] px-1.5 py-0.5 hover:border-[#D4D3CE] hover:text-[#111111]"
      >
        <span>{display ?? truncateMid(value)}</span>
        {copied ? (
          <Check size={12} weight="bold" className="text-[#346538]" />
        ) : (
          <Copy size={12} weight="regular" className="text-[#787774]" />
        )}
      </button>
      {explorerHref && (
        <a
          href={explorerHref}
          target="_blank"
          rel="noreferrer"
          title="Inspect on Stellar Expert Testnet"
          className="rounded p-0.5 text-[#787774] hover:bg-[#F2F1EE] hover:text-[#111111]"
        >
          <ArrowSquareOut size={13} weight="bold" />
        </a>
      )}
    </span>
  );
}

export interface ActivityNotice {
  status: "busy" | "success" | "error";
  title: string;
  detail?: string;
  txHash?: string;
  meta?: string;
}

export function ActivityBanner({
  notice,
  onDismiss,
}: {
  notice: ActivityNotice | null;
  onDismiss: () => void;
}) {
  if (!notice) return null;
  const toneBorder =
    notice.status === "error"
      ? "border-[#F6CFD1] bg-[#FDEBEC]/70"
      : notice.status === "success"
        ? "border-[#D4E4D2] bg-[#EDF3EC]/70"
        : "border-[#C5E3F8] bg-[#E1F3FE]/60";

  return (
    <div
      className={`animate-enter mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-sm ${toneBorder}`}
    >
      <div className="flex items-start gap-3">
        {notice.status === "busy" && (
          <span className="mt-1 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#1F6C9F] border-t-transparent" />
        )}
        <div>
          <p className="font-medium text-[#111111]">{notice.title}</p>
          {notice.detail && <p className="mt-0.5 text-xs text-[#4A4A47]">{notice.detail}</p>}
          {notice.meta && (
            <p className="mt-1 font-mono text-[11px] text-[#5B5B57]">{notice.meta}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {notice.txHash && <CopyChip value={notice.txHash} explorerKind="tx" />}
        {notice.status !== "busy" && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded px-2 py-1 text-xs font-medium text-[#4A4A47] hover:bg-black/5 hover:text-[#111111]"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
