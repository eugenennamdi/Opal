import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { ArrowUpRight, Check, Copy, LockSimple, X } from "@phosphor-icons/react";
import { STELLAR_TESTNET } from "@vire/sdk";
import { cn } from "../../lib/utils";

/* -------------------------------------------------------------------------- */
/* Brand Mark                                                                  */
/* -------------------------------------------------------------------------- */

export function VireMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={cn("h-7 w-7 shrink-0", className)}
    >
      <rect width="28" height="28" rx="7" fill="#141413" />
      <path
        d="M8.5 9.25L14 19.75L19.5 9.25"
        stroke="#F8F8F6"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="9.25" r="1.6" fill="#10B981" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Button (shadcn CVA + Emil tactile press physics)                           */
/* -------------------------------------------------------------------------- */

const buttonVariants = cva(
  "vire-press inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] font-medium select-none disabled:pointer-events-none disabled:opacity-40 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#141413] text-[#F8F8F6] shadow-[0_1px_2px_rgba(20,20,19,0.16),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#272724]",
        secondary:
          "bg-white text-[#141413] shadow-[0_0_0_1px_rgba(20,20,19,0.11),0_1px_2px_rgba(20,20,19,0.04)] hover:bg-[#F5F4F0]",
        ghost:
          "bg-transparent text-[#52514D] hover:bg-[#141413]/[0.05] hover:text-[#141413]",
        emerald:
          "bg-[#0E6F4E] text-white shadow-[0_1px_2px_rgba(14,111,78,0.22),inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-[#0B5B40]",
      },
      size: {
        sm: "h-8 px-2.5 text-xs",
        md: "h-9 px-3.5 text-[13px]",
        lg: "h-10 px-4 text-[13px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

/* -------------------------------------------------------------------------- */
/* Form Controls (shadcn clean hairline inputs)                               */
/* -------------------------------------------------------------------------- */

export function FieldLabel({
  children,
  hint,
  className,
}: {
  children: React.ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("mb-1.5 flex items-baseline justify-between gap-2", className)}>
      <span className="text-xs font-medium text-[#52514D]">{children}</span>
      {hint && <span className="font-mono text-[11px] text-[#7A7974]">{hint}</span>}
    </div>
  );
}

export function Input({
  className,
  suffix,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { suffix?: string }) {
  if (!suffix) {
    return (
      <input
        className={cn(
          "h-9 w-full rounded-[8px] bg-[#F8F8F6] px-3 text-[13px] text-[#141413] placeholder:text-[#9A9993]",
          "shadow-[inset_0_0_0_1px_rgba(20,20,19,0.1)] transition-[box-shadow,background-color] duration-150 ease-out",
          "hover:shadow-[inset_0_0_0_1px_rgba(20,20,19,0.18)] focus:bg-white focus:shadow-[inset_0_0_0_1.5px_rgba(20,20,19,0.65)] focus:outline-none",
          className,
        )}
        {...props}
      />
    );
  }
  return (
    <div className="relative">
      <input
        className={cn(
          "h-9 w-full rounded-[8px] bg-[#F8F8F6] pl-3 pr-16 text-[13px] text-[#141413] placeholder:text-[#9A9993]",
          "shadow-[inset_0_0_0_1px_rgba(20,20,19,0.1)] transition-[box-shadow,background-color] duration-150 ease-out",
          "hover:shadow-[inset_0_0_0_1px_rgba(20,20,19,0.18)] focus:bg-white focus:shadow-[inset_0_0_0_1.5px_rgba(20,20,19,0.65)] focus:outline-none",
          className,
        )}
        {...props}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-medium text-[#7A7974]">
        {suffix}
      </span>
    </div>
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-9 w-full cursor-pointer rounded-[8px] bg-[#F8F8F6] px-3 text-[13px] text-[#141413]",
        "shadow-[inset_0_0_0_1px_rgba(20,20,19,0.1)] transition-[box-shadow,background-color] duration-150 ease-out",
        "hover:shadow-[inset_0_0_0_1px_rgba(20,20,19,0.18)] focus:bg-white focus:shadow-[inset_0_0_0_1.5px_rgba(20,20,19,0.65)] focus:outline-none",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

/* -------------------------------------------------------------------------- */
/* Quiet Semantic Tags (replaces noisy uppercase pill soup)                   */
/* -------------------------------------------------------------------------- */

export type TagTone = "neutral" | "emerald" | "crimson" | "amber";

const TAG_STYLES: Record<TagTone, string> = {
  neutral: "bg-[#F3F2EE] text-[#52514D] shadow-[inset_0_0_0_1px_rgba(20,20,19,0.06)]",
  emerald: "bg-[#EAF5F0] text-[#0E6F4E] shadow-[inset_0_0_0_1px_rgba(14,111,78,0.14)]",
  crimson: "bg-[#FEF3F2] text-[#B42318] shadow-[inset_0_0_0_1px_rgba(180,35,24,0.14)]",
  amber: "bg-[#FDF5E7] text-[#9A5B13] shadow-[inset_0_0_0_1px_rgba(154,91,19,0.14)]",
};

export function Tag({
  tone = "neutral",
  dot,
  className,
  children,
}: {
  tone?: TagTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const dotColor =
    tone === "emerald"
      ? "bg-[#0E6F4E]"
      : tone === "crimson"
        ? "bg-[#B42318]"
        : tone === "amber"
          ? "bg-[#9A5B13]"
          : "bg-[#7A7974]";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 text-[11px] font-medium leading-4",
        TAG_STYLES[tone],
        className,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", dotColor)} />}
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Emil Kowalski clip-path Dual-Layer Segmented Control                       */
/* -------------------------------------------------------------------------- */

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  variant = "light",
  instant = false,
  className,
  ariaLabel,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: "light" | "ink";
  instant?: boolean;
  className?: string;
  ariaLabel: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [clip, setClip] = useState<string>("inset(0px 100% 0px 0px round 7px)");
  const [measured, setMeasured] = useState(false);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const activeEl = itemRefs.current[value];
    if (!container || !activeEl) return;
    const cRect = container.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    const left = Math.max(0, aRect.left - cRect.left);
    const right = Math.max(0, cRect.right - aRect.right);
    const top = Math.max(0, aRect.top - cRect.top);
    const bottom = Math.max(0, cRect.bottom - aRect.bottom);
    setClip(`inset(${top}px ${right}px ${bottom}px ${left}px round 7px)`);
    setMeasured(true);
  }, [value]);

  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container) return;
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      ro.observe(container);
      Object.values(itemRefs.current).forEach((el) => {
        if (el) ro!.observe(el);
      });
    }
    window.addEventListener("resize", measure);
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) measure();
    });
    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, options]);

  const activeLayerStyles =
    variant === "ink"
      ? "bg-[#141413] text-[#F8F8F6]"
      : "bg-white text-[#141413] shadow-[0_0_0_1px_rgba(20,20,19,0.06),0_1px_2px_rgba(20,20,19,0.06)]";

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex items-center rounded-[9px] bg-[#EFECE6]/85 p-[3px] shadow-[inset_0_0_0_1px_rgba(20,20,19,0.06)]",
        className,
      )}
    >
      {/* Base inactive layer */}
      <div className="flex w-full items-center gap-0.5">
        {options.map((opt) => {
          const isActive = opt.id === value;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                itemRefs.current[opt.id] = el;
              }}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => onChange(opt.id)}
              className="relative flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 py-1.5 text-xs font-medium text-[#666560] transition-colors duration-150 hover:text-[#141413]"
            >
              {opt.icon}
              <span>{opt.label}</span>
              {opt.shortcut && (
                <kbd className="hidden rounded bg-[#141413]/[0.05] px-1 py-px font-mono text-[10px] text-[#7A7974] lg:inline">
                  {opt.shortcut}
                </kbd>
              )}
            </button>
          );
        })}
      </div>

      {/* Hardware-accelerated clip-path active layer (Emil dual-layer technique) */}
      <div
        aria-hidden="true"
        style={{ clipPath: clip }}
        className={cn(
          "pointer-events-none absolute inset-0 flex items-center p-[3px]",
          !measured ? "opacity-0" : "opacity-100",
          instant ? "vire-clip-instant" : "vire-clip-layer",
        )}
      >
        <div className={cn("flex w-full items-center gap-0.5 rounded-[7px]", activeLayerStyles)}>
          {options.map((opt) => (
            <div
              key={opt.id}
              className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-3 py-1.5 text-xs font-medium"
            >
              {opt.icon}
              <span>{opt.label}</span>
              {opt.shortcut && (
                <kbd
                  className={cn(
                    "hidden rounded px-1 py-px font-mono text-[10px] lg:inline",
                    variant === "ink"
                      ? "bg-white/15 text-[#F8F8F6]/80"
                      : "bg-[#141413]/[0.06] text-[#52514D]",
                  )}
                >
                  {opt.shortcut}
                </kbd>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* CopyChip with Blur-Masked Icon Morph                                       */
/* -------------------------------------------------------------------------- */

export function truncateMid(value: string, head = 6, tail = 5): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function CopyChip({
  value,
  display,
  explorerKind,
  className,
}: {
  value: string;
  display?: string;
  explorerKind?: "tx" | "contract" | "account";
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard denial in headless contexts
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
    <span className={cn("inline-flex items-center gap-1 font-mono text-[11.5px] text-[#52514D]", className)}>
      <button
        type="button"
        onClick={onCopy}
        title={`Copy ${value}`}
        className="vire-press inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] bg-[#F3F2EE] px-2 py-0.5 shadow-[inset_0_0_0_1px_rgba(20,20,19,0.06)] hover:bg-[#EAE8E2] hover:text-[#141413]"
      >
        <span>{display ?? truncateMid(value)}</span>
        <span className="relative inline-flex h-3 w-3 items-center justify-center">
          <Copy
            size={11}
            weight="regular"
            className={cn(
              "vire-icon-morph absolute text-[#7A7974]",
              copied ? "scale-75 opacity-0 blur-[2px]" : "scale-100 opacity-100 blur-0",
            )}
          />
          <Check
            size={11}
            weight="bold"
            className={cn(
              "vire-icon-morph absolute text-[#0E6F4E]",
              copied ? "scale-100 opacity-100 blur-0" : "scale-75 opacity-0 blur-[2px]",
            )}
          />
        </span>
      </button>
      {explorerHref && (
        <a
          href={explorerHref}
          target="_blank"
          rel="noreferrer"
          title="Inspect on Stellar Expert Testnet"
          className="inline-flex h-5 w-5 items-center justify-center rounded-[5px] text-[#7A7974] transition-colors duration-150 hover:bg-[#141413]/[0.06] hover:text-[#141413]"
        >
          <ArrowUpRight size={12} weight="bold" />
        </a>
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Cryptographic X-Ray Value Reveal (Emil blur-mask crossfade)                */
/* -------------------------------------------------------------------------- */

export function XRayAmount({
  unlocked,
  value,
  subtext,
  large = false,
}: {
  unlocked: boolean;
  value?: string;
  subtext?: string;
  large?: boolean;
}) {
  return (
    <div className="relative inline-flex flex-col items-end">
      {unlocked && value ? (
        <div className="vire-enter text-right">
          <p
            className={cn(
              "tabular-nums font-mono font-medium tracking-tight text-[#0E6F4E]",
              large ? "text-2xl" : "text-[13.5px]",
            )}
          >
            {value}
          </p>
          {subtext && <p className="mt-0.5 font-mono text-[11px] text-[#7A7974]">{subtext}</p>}
        </div>
      ) : (
        <span
          className={cn(
            "vire-redacted-pill vire-xray-locked inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 font-mono text-[11px] font-medium text-[#B42318] shadow-[inset_0_0_0_1px_rgba(180,35,24,0.16)]",
            large && "px-3 py-1.5 text-xs",
          )}
        >
          <LockSimple size={11} weight="bold" />
          Encrypted
        </span>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Accessible Shadcn Dialog (@radix-ui/react-dialog)                          */
/* -------------------------------------------------------------------------- */

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="vire-dialog-overlay fixed inset-0 z-50 bg-[#141413]/30 backdrop-blur-[3px]" />
      <DialogPrimitive.Content
        className={cn(
          "vire-dialog-content fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-[460px] rounded-[14px] bg-white p-6 shadow-[var(--shadow-dialog)] focus:outline-none",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="Close dialog"
          className="vire-press absolute right-4 top-4 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[7px] text-[#7A7974] hover:bg-[#141413]/[0.06] hover:text-[#141413]"
        >
          <X size={15} weight="bold" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn("font-editorial text-[26px] font-normal text-[#141413]", className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn("mt-1.5 text-[13px] leading-relaxed text-[#52514D]", className)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Layout-Matched Skeleton Loader (replaces generic spinner box)              */
/* -------------------------------------------------------------------------- */

export function WorkspaceSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading Stellar Protocol 30 workspace">
      <div className="space-y-3 pb-2">
        <div className="vire-skeleton h-3 w-44 rounded" />
        <div className="vire-skeleton h-10 w-96 max-w-full rounded-md" />
      </div>

      {/* Unified balance strip skeleton */}
      <div className="vire-surface grid grid-cols-1 divide-y divide-[#141413]/[0.06] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2.5 p-5">
            <div className="vire-skeleton h-3 w-28 rounded" />
            <div className="vire-skeleton h-7 w-32 rounded" />
            <div className="vire-skeleton h-3 w-40 rounded" />
          </div>
        ))}
      </div>

      {/* Main 12-col skeleton */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="vire-surface space-y-4 p-6 lg:col-span-7">
          <div className="vire-skeleton h-4 w-48 rounded" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center justify-between py-2">
              <div className="space-y-1.5">
                <div className="vire-skeleton h-3.5 w-52 rounded" />
                <div className="vire-skeleton h-3 w-36 rounded" />
              </div>
              <div className="vire-skeleton h-4 w-20 rounded" />
            </div>
          ))}
        </div>
        <div className="vire-surface space-y-4 p-6 lg:col-span-5">
          <div className="vire-skeleton h-9 w-full rounded-[8px]" />
          <div className="vire-skeleton h-10 w-full rounded-[8px]" />
          <div className="vire-skeleton h-10 w-full rounded-[8px]" />
          <div className="vire-skeleton h-10 w-full rounded-[8px]" />
        </div>
      </div>
    </div>
  );
}
