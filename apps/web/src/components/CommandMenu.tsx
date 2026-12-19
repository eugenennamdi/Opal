import React, { useEffect, useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ArrowsClockwise,
  Buildings,
  Code,
  DownloadSimple,
  Eye,
  Fingerprint,
  House,
  MagnifyingGlass,
  Receipt,
  UserCircle,
} from "@phosphor-icons/react";
import { formatUsdc } from "@opal/sdk";
import {
  isVerificationDeposit,
  type InvoiceRecord,
  type WorkspaceSnapshot,
} from "../lib/opal-runtime";
import { cn } from "../lib/utils";

export interface CommandItem {
  id: string;
  group: "Navigation" | "Quick actions" | "Client invoices";
  label: string;
  hint?: string;
  shortcut?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export function CommandMenu({
  open,
  onOpenChange,
  snapshot,
  auditorUnlocked,
  inspectorMode,
  onNavigate,
  onGoLanding,
  onToggleAuditor,
  onToggleInspector,
  onOpenPasskey,
  onExportCsv,
  onSync,
  onInspectInvoice,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  snapshot: WorkspaceSnapshot | null;
  auditorUnlocked: boolean;
  inspectorMode: boolean;
  onNavigate: (tab: "company" | "customer" | "employee" | "auditor") => void;
  onGoLanding: () => void;
  onToggleAuditor: () => void;
  onToggleInspector: () => void;
  onOpenPasskey: () => void;
  onExportCsv: () => void;
  onSync: () => void;
  onInspectInvoice: (inv: InvoiceRecord) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: "nav-company",
        group: "Navigation",
        label: "Overview",
        hint: "Business balances, invoices & payroll",
        shortcut: "1",
        icon: <Buildings size={15} weight="regular" />,
        onSelect: () => onNavigate("company"),
      },
      {
        id: "nav-customer",
        group: "Navigation",
        label: "Invoices (Client Checkout)",
        hint: "Pay client invoices & deposit addresses",
        shortcut: "2",
        icon: <Receipt size={15} weight="regular" />,
        onSelect: () => onNavigate("customer"),
      },
      {
        id: "nav-employee",
        group: "Navigation",
        label: "Payroll & Team (Employee)",
        hint: "Private paystubs & income verification",
        shortcut: "3",
        icon: <UserCircle size={15} weight="regular" />,
        onSelect: () => onNavigate("employee"),
      },
      {
        id: "nav-auditor",
        group: "Navigation",
        label: "Opal Auditor View (X-Ray Ledger)",
        hint: auditorUnlocked ? "View-only access active" : "Opaque public ledger",
        shortcut: "4",
        icon: <Eye size={15} weight="regular" />,
        onSelect: () => onNavigate("auditor"),
      },
      {
        id: "nav-home",
        group: "Navigation",
        label: "Opal Overview (Home)",
        hint: "Return to interactive intro",
        icon: <House size={15} weight="regular" />,
        onSelect: onGoLanding,
      },
      {
        id: "act-xray",
        group: "Quick actions",
        label: auditorUnlocked
          ? "Switch to Public Ledger View"
          : "Unlock Opal Auditor View (Read-only)",
        hint: "Compare opaque vs. crystal-clear books",
        icon: <Eye size={15} weight="bold" />,
        onSelect: onToggleAuditor,
      },
      {
        id: "act-inspector",
        group: "Quick actions",
        label: inspectorMode ? "Hide Protocol 30 Inspector" : "Show Protocol 30 Inspector",
        hint: "Contracts, CAP-84 & ZK proof telemetry",
        icon: <Code size={15} weight="regular" />,
        onSelect: onToggleInspector,
      },
      {
        id: "act-csv",
        group: "Quick actions",
        label: "Download Reconciled CSV",
        hint: "Accounting export",
        icon: <DownloadSimple size={15} weight="regular" />,
        onSelect: onExportCsv,
      },
      {
        id: "act-passkey",
        group: "Quick actions",
        label: "Passkey Sign-In & Sandbox",
        hint: "FaceID / TouchID account",
        icon: <Fingerprint size={15} weight="regular" />,
        onSelect: onOpenPasskey,
      },
      {
        id: "act-sync",
        group: "Quick actions",
        label: "Refresh Live Balances",
        hint: snapshot ? `Ledger #${snapshot.latestLedger}` : "Sync Stellar Testnet",
        icon: <ArrowsClockwise size={15} weight="regular" />,
        onSelect: onSync,
      },
    ];

    if (snapshot) {
      const invoicesForMenu = inspectorMode
        ? snapshot.invoices
        : snapshot.invoices.filter((i) => !isVerificationDeposit(i));
      for (const inv of invoicesForMenu.slice(0, 8)) {
        base.push({
          id: `inv-${inv.id.toString()}`,
          group: "Client invoices",
          label: `Invoice #${inv.id.toString()} · ${inv.memoLabel}`,
          hint: formatUsdc(
            inv.effectivePaidAmount > 0n ? inv.effectivePaidAmount : inv.expectedAmount,
          ),
          icon: <Receipt size={15} weight="regular" />,
          onSelect: () => onInspectInvoice(inv),
        });
      }
    }
    return base;
  }, [
    snapshot,
    auditorUnlocked,
    inspectorMode,
    onNavigate,
    onGoLanding,
    onToggleAuditor,
    onToggleInspector,
    onExportCsv,
    onOpenPasskey,
    onSync,
    onInspectInvoice,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint?.toLowerCase().includes(q) ?? false) ||
        item.group.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const execute = (item: CommandItem | undefined) => {
    if (!item) return;
    onOpenChange(false);
    item.onSelect();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(filtered[activeIdx]);
    }
  };

  const groups: Array<"Navigation" | "Quick actions" | "Client invoices"> = [
    "Navigation",
    "Quick actions",
    "Client invoices",
  ];

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0B0D11]/30 backdrop-blur-[3px]" />
        <DialogPrimitive.Content
          aria-label="Command menu"
          onKeyDown={handleKeyDown}
          className="opal-command-content opal-glass-chrome fixed left-1/2 top-[14vh] z-50 w-[calc(100%-2rem)] max-w-[540px] overflow-hidden rounded-[14px] focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Opal Quick Search</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Jump to pages, invoices, or toggle Opal Auditor View and Protocol 30 Inspector.
          </DialogPrimitive.Description>

          <div className="flex items-center gap-2.5 border-b border-[#0B0D11]/[0.07] px-4 py-3">
            <MagnifyingGlass size={16} weight="bold" className="shrink-0 text-[#667085]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search invoices, pages, or actions…"
              className="w-full bg-transparent text-[13.5px] text-[#0B0D11] placeholder:text-[#667085] focus:outline-none"
            />
            <kbd className="rounded-[5px] bg-[#F2F4F7] px-1.5 py-0.5 font-mono text-[10px] text-[#667085]">
              ESC
            </kbd>
          </div>

          <div className="max-h-[min(520px,62vh)] overflow-y-auto p-1.5 pb-3">
            {filtered.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#667085]">
                No matching pages, invoices, or actions.
              </div>
            ) : (
              groups.map((group) => {
                const groupItems = filtered.filter((i) => i.group === group);
                if (groupItems.length === 0) return null;
                return (
                  <div key={group} className="mb-1.5 last:mb-0">
                    <p className="px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[#667085]">
                      {group}
                    </p>
                    {groupItems.map((item) => {
                      const idx = filtered.indexOf(item);
                      const isActive = idx === activeIdx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIdx(idx)}
                          onClick={() => execute(item)}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[8px] px-2.5 py-1.5 text-left text-[13px]",
                            isActive
                              ? "bg-[#F2F4F7] text-[#0B0D11]"
                              : "text-[#475467] hover:bg-[#F7F9FB]",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className="shrink-0 text-[#667085]">{item.icon}</span>
                            <span className="truncate font-medium">{item.label}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {item.hint && (
                              <span className="font-mono text-[11px] text-[#667085]">
                                {item.hint}
                              </span>
                            )}
                            {item.shortcut && (
                              <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#475467] shadow-[0_0_0_1px_rgba(11,13,17,0.08)]">
                                {item.shortcut}
                              </kbd>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-[#0B0D11]/[0.07] bg-[#F7F9FB]/90 px-4 py-2 font-mono text-[10.5px] text-[#667085]">
            <span>↑↓ navigate · ↵ open</span>
            <span>{filtered.length} commands</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
