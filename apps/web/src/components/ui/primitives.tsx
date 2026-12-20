import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { ArrowUpRight, CaretDown, Check, Copy, LockSimple, X } from "@phosphor-icons/react";
import { STELLAR_TESTNET } from "@opal/sdk";
import { cn } from "../../lib/utils";

export { OpalMark, OpalWordmark, type OpalMarkVariant } from "./brand";

/* -------------------------------------------------------------------------- */
/* Button (shadcn CVA + Emil tactile press physics + Volcanic Obsidian ink)   */
/* -------------------------------------------------------------------------- */

const buttonVariants = cva(
  "opal-press inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] font-medium select-none disabled:pointer-events-none disabled:opacity-40 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#0B0D11] text-white shadow-[0_1px_2px_rgba(11,13,17,0.2),inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-[#1A1E26]",
        secondary:
          "bg-white text-[#0B0D11] shadow-[0_0_0_1px_rgba(11,13,17,0.11),0_1px_2px_rgba(11,13,17,0.04)] hover:bg-[#F7F9FB]",
        ghost:
          "bg-transparent text-[#475467] hover:bg-[#0B0D11]/[0.05] hover:text-[#0B0D11]",
        emerald:
          "bg-[#0A6B63] text-white shadow-[0_1px_2px_rgba(10,107,99,0.26),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#085852]",
        darkGhost:
          "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] hover:bg-white/16",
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
/* Form Controls (WCAG AA contrast calibrated for Cold Mineral surfaces)      */
/* -------------------------------------------------------------------------- */

export function FieldLabel({
  children,
  hint,
  htmlFor,
  className,
}: {
  children: React.ReactNode;
  hint?: string;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={cn("mb-1.5 flex items-baseline justify-between gap-2", className)}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-xs font-medium text-[#475467]">
          {children}
        </label>
      ) : (
        <span className="text-xs font-medium text-[#475467]">{children}</span>
      )}
      {hint && <span className="font-mono text-[11px] text-[#667085]">{hint}</span>}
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
          "h-9 w-full rounded-[9px] bg-[#F7F9FB] px-3 text-[13px] text-[#0B0D11] placeholder:text-[#667085]",
          "shadow-[inset_0_0_0_1px_rgba(11,13,17,0.1)] transition-[box-shadow,background-color] duration-150 ease-out",
          "hover:shadow-[inset_0_0_0_1px_rgba(11,13,17,0.18)] focus:bg-white focus:shadow-[inset_0_0_0_1.5px_rgba(11,13,17,0.75)] focus:outline-none",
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
          "h-9 w-full rounded-[9px] bg-[#F7F9FB] pl-3 pr-16 text-[13px] text-[#0B0D11] placeholder:text-[#667085]",
          "shadow-[inset_0_0_0_1px_rgba(11,13,17,0.1)] transition-[box-shadow,background-color] duration-150 ease-out",
          "hover:shadow-[inset_0_0_0_1px_rgba(11,13,17,0.18)] focus:bg-white focus:shadow-[inset_0_0_0_1.5px_rgba(11,13,17,0.75)] focus:outline-none",
          className,
        )}
        {...props}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-medium text-[#667085]">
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
    <div className="relative">
      <select
        className={cn(
          "opal-select h-9 w-full cursor-pointer rounded-[9px] bg-[#F7F9FB] pl-3 pr-9 text-[13px] text-[#0B0D11]",
          "shadow-[inset_0_0_0_1px_rgba(11,13,17,0.1)] transition-[box-shadow,background-color] duration-150 ease-out",
          "hover:shadow-[inset_0_0_0_1px_rgba(11,13,17,0.18)] focus:bg-white focus:shadow-[inset_0_0_0_1.5px_rgba(11,13,17,0.75)] focus:outline-none",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <CaretDown
        size={13}
        weight="bold"
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#667085]"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Quiet Semantic Tags                                                        */
/* -------------------------------------------------------------------------- */

export type TagTone = "neutral" | "emerald" | "crimson" | "amber" | "dark";

const TAG_STYLES: Record<TagTone, string> = {
  neutral: "bg-[#F2F4F7] text-[#475467] shadow-[inset_0_0_0_1px_rgba(11,13,17,0.06)]",
  emerald: "bg-[#EDF7F6] text-[#0A6B63] shadow-[inset_0_0_0_1px_rgba(10,107,99,0.16)]",
  crimson: "bg-[#FEF3F2] text-[#B42318] shadow-[inset_0_0_0_1px_rgba(180,35,24,0.14)]",
  amber: "bg-[#FFFBEB] text-[#B45309] shadow-[inset_0_0_0_1px_rgba(180,83,9,0.16)]",
  dark: "bg-white/10 text-[#E5E9F0] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]",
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
      ? "bg-[#0A6B63]"
      : tone === "crimson"
        ? "bg-[#B42318]"
        : tone === "amber"
          ? "bg-[#B45309]"
          : tone === "dark"
            ? "bg-[#14B8A6]"
            : "bg-[#667085]";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2 py-0.5 text-[11px] font-medium leading-4",
        TAG_STYLES[tone],
        className,
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotColor)} />}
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
      ? "bg-[#0B0D11] text-white shadow-[0_1px_2px_rgba(11,13,17,0.2)]"
      : "bg-white text-[#0B0D11] shadow-[0_0_0_1px_rgba(11,13,17,0.06),0_1px_3px_rgba(11,13,17,0.07)]";

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex items-center overflow-hidden rounded-[10px] bg-[#E8ECF1]/85 p-[3px] shadow-[inset_0_0_0_1px_rgba(11,13,17,0.06)]",
        className,
      )}
    >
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
              className="relative flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 py-1.5 text-xs font-medium text-[#475467] transition-colors duration-150 hover:text-[#0B0D11] sm:px-3"
            >
              {opt.icon}
              <span>{opt.label}</span>
              {opt.shortcut && (
                <kbd className="hidden rounded bg-[#0B0D11]/[0.05] px-1 py-px font-mono text-[10px] text-[#667085] lg:inline">
                  {opt.shortcut}
                </kbd>
              )}
            </button>
          );
        })}
      </div>

      <div
        aria-hidden="true"
        style={{ clipPath: clip }}
        className={cn(
          "pointer-events-none absolute inset-0 flex items-center p-[3px]",
          !measured ? "opacity-0" : "opacity-100",
          instant ? "opal-clip-instant" : "opal-clip-layer",
        )}
      >
        <div className={cn("flex w-full items-center gap-0.5 rounded-[7px]", activeLayerStyles)}>
          {options.map((opt) => (
            <div
              key={opt.id}
              className="flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 py-1.5 text-xs font-medium sm:px-3"
            >
              {opt.icon}
              <span>{opt.label}</span>
              {opt.shortcut && (
                <kbd
                  className={cn(
                    "hidden rounded px-1 py-px font-mono text-[10px] lg:inline",
                    variant === "ink"
                      ? "bg-white/15 text-white/80"
                      : "bg-[#0B0D11]/[0.06] text-[#475467]",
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
  dark = false,
  className,
}: {
  value: string;
  display?: string;
  explorerKind?: "tx" | "contract" | "account";
  dark?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard denial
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
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-mono text-[11.5px]",
        dark ? "text-[#CBD5E1]" : "text-[#475467]",
        className,
      )}
    >
      <button
        type="button"
        onClick={onCopy}
        title={`Copy ${value}`}
        className={cn(
          "opal-press inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2 py-0.5",
          dark
            ? "bg-white/10 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] hover:bg-white/16"
            : "bg-[#F2F4F7] shadow-[inset_0_0_0_1px_rgba(11,13,17,0.06)] hover:bg-[#E7EBF0] hover:text-[#0B0D11]",
        )}
      >
        <span>{display ?? truncateMid(value)}</span>
        <span className="relative inline-flex h-3 w-3 items-center justify-center">
          <Copy
            size={11}
            weight="regular"
            className={cn(
              "opal-icon-morph absolute",
              dark ? "text-[#98A2B3]" : "text-[#667085]",
              copied ? "scale-75 opacity-0 blur-[2px]" : "scale-100 opacity-100 blur-0",
            )}
          />
          <Check
            size={11}
            weight="bold"
            className={cn(
              "opal-icon-morph absolute",
              dark ? "text-[#14B8A6]" : "text-[#0A6B63]",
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
          onClick={(e) => e.stopPropagation()}
          title="Verify live record on Stellar"
          aria-label="Verify live record on Stellar"
          className={cn(
            "inline-flex h-5 w-5 items-center justify-center rounded-[5px] transition-colors duration-150",
            dark
              ? "text-[#98A2B3] hover:bg-white/10 hover:text-white"
              : "text-[#667085] hover:bg-[#0B0D11]/[0.06] hover:text-[#0B0D11]",
          )}
        >
          <ArrowUpRight size={12} weight="bold" />
        </a>
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Cryptographic Hex-Scramble X-Ray Reveal (180ms optical decode)             */
/* -------------------------------------------------------------------------- */

const HEX_GLYPHS = "abcdef";

function useScrambleText(target: string | undefined, active: boolean): string {
  const [shown, setShown] = useState(target ?? "");

  useEffect(() => {
    if (!active || !target) {
      setShown(target ?? "");
      return;
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setShown(target);
      return;
    }

    const duration = 180;
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      if (progress >= 1) {
        setShown(target);
        return;
      }
      const lockedChars = Math.floor(progress * target.length);
      let next = "";
      for (let i = 0; i < target.length; i++) {
        const ch = target[i]!;
        if (i < lockedChars || ch === "$" || ch === "," || ch === "." || ch === " ") {
          next += ch;
        } else {
          next += HEX_GLYPHS[(i * 5 + Math.floor(now / 26)) % HEX_GLYPHS.length];
        }
      }
      setShown(next);
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active]);

  return shown;
}

export function XRayAmount({
  unlocked,
  value,
  subtext,
  large = false,
  align = "right",
}: {
  unlocked: boolean;
  value?: string;
  subtext?: string;
  large?: boolean;
  align?: "left" | "right";
}) {
  const decodedText = useScrambleText(value, unlocked);

  return (
    <div
      className={cn(
        "relative inline-flex flex-col",
        align === "right" ? "items-end text-right" : "items-start text-left",
      )}
    >
      {unlocked && value ? (
        <div className="opal-decode-focus">
          <p
            className={cn(
              "tabular-nums font-mono font-medium tracking-[-0.025em] text-[#0A6B63]",
              large ? "text-[26px] leading-tight" : "text-[13.5px]",
            )}
          >
            {decodedText}
          </p>
          {subtext && <p className="mt-0.5 font-mono text-[11px] text-[#667085]">{subtext}</p>}
        </div>
      ) : (
        <span
          className={cn(
            "opal-redacted-pill inline-flex select-none items-center gap-1.5 rounded-[7px] px-2.5 py-1 font-mono text-[11px] font-medium text-[#B42318] shadow-[inset_0_0_0_1px_rgba(180,35,24,0.16)]",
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
/* Accessible Shadcn Dialog (@radix-ui/react-dialog + Translucent Chrome)     */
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
      <DialogPrimitive.Overlay className="opal-dialog-overlay fixed inset-0 z-50 bg-[#0B0D11]/35 backdrop-blur-[4px]" />
      <DialogPrimitive.Content
        className={cn(
          "opal-dialog-content opal-glass-chrome fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-[464px] rounded-[16px] p-6 focus:outline-none",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="Close dialog"
          className="opal-press absolute right-4 top-4 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] text-[#667085] hover:bg-[#0B0D11]/[0.06] hover:text-[#0B0D11]"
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
      className={cn("font-display text-[22px] font-medium text-[#0B0D11]", className)}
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
      className={cn("mt-1.5 text-[13px] leading-relaxed text-[#475467]", className)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Slide-Over Inspector Sheet (Apple iOS drawer curve + translucent scrim)    */
/* -------------------------------------------------------------------------- */

export function InspectorSheet({
  open,
  onOpenChange,
  eyebrow,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="opal-dialog-overlay fixed inset-0 z-50 bg-[#0B0D11]/25 backdrop-blur-[3px]" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="opal-sheet-content fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col bg-white shadow-[var(--shadow-sheet)] focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#0B0D11]/[0.07] bg-[#F7F9FB]/85 px-6 py-5 backdrop-blur-md">
            <div className="min-w-0">
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#667085]">
                {eyebrow}
              </p>
              <DialogPrimitive.Title className="font-display mt-1 text-[22px] font-medium text-[#0B0D11]">
                {title}
              </DialogPrimitive.Title>
              {subtitle && (
                <DialogPrimitive.Description className="mt-1 text-xs text-[#667085]">
                  {subtitle}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Close inspector"
              className="opal-press inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[#667085] hover:bg-[#0B0D11]/[0.06] hover:text-[#0B0D11]"
            >
              <X size={15} weight="bold" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* -------------------------------------------------------------------------- */
/* Layout-Matched Skeleton Loader                                             */
/* -------------------------------------------------------------------------- */

export function WorkspaceSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading Opal Stellar Protocol 30 workspace">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2.5">
          <div className="opal-skeleton h-3 w-40 rounded" />
          <div className="opal-skeleton h-11 w-72 rounded-md" />
        </div>
        <div className="opal-skeleton h-9 w-36 rounded-[9px]" />
      </div>

      <div className="opal-skeleton h-24 w-full rounded-[13px]" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="opal-skeleton h-14 w-full rounded-[11px]" />
          ))}
        </div>
        <div className="opal-skeleton h-80 w-full rounded-[13px] lg:col-span-5" />
      </div>
    </div>
  );
}
