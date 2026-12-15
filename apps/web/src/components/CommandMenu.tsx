import React, { useEffect, useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ArrowsClockwise,
  Buildings,
  DownloadSimple,
  Eye,
  Fingerprint,
  MagnifyingGlass,
  Receipt,
  UserCircle,
} from "@phosphor-icons/react";
import { formatUsdc } from "@vire/sdk";
import type { InvoiceRecord, WorkspaceSnapshot } from "../lib/vire-runtime";
import { cn } from "../lib/utils";

export interface CommandItem {
  id: string;
  group: "Workspaces" | "Quick actions" | "Invoices";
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
  onNavigate,
  onToggleAuditor,
  onOpenPasskey,
  onExportCsv,
  onSync,
  onInspectInvoice,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  snapshot: WorkspaceSnapshot | null;
  auditorUnlocked: boolean;
  onNavigate: (tab: "company" | "customer" | "employee" | "auditor") => void;
  onToggleAuditor: () => void;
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
        group: "Workspaces",
        label: "Treasury overview",
        hint: "Vault, shield pool & payroll dock",
        shortcut: "1",
        icon: <Buildings size={15} weight="regular" />,
        onSelect: () => onNavigate("company"),
      },
      {
        id: "nav-customer",
        group: "Workspaces",
        label: "Customer checkout",
        hint: "CAP-84 W-address derivation & raw SAC",
        shortcut: "2",
        icon: <Receipt size={15} weight="regular" />,
        onSelect: () => onNavigate("customer"),
      },
      {
        id: "nav-employee",
        group: "Workspaces",
        label: "Employee portal",
        hint: "Private pay & ZK Proof of Income",
        shortcut: "3",
        icon: <UserCircle size={15} weight="regular" />,
        onSelect: () => onNavigate("employee"),
      },
      {
        id: "nav-auditor",
        group: "Workspaces",
        label: "Auditor X-Ray ledger",
        hint: auditorUnlocked ? "Decryption active" : "Public chain ciphertexts",
        shortcut: "4",
        icon: <Eye size={15} weight="regular" />,
        onSelect: () => onNavigate("auditor"),
      },
      {
        id: "act-xray",
        group: "Quick actions",
        label: auditorUnlocked ? "Lock Auditor View (return to Public X-Ray)" : "Unlock Auditor View Key (read-only)",
        hint: "Grumpkin client-side decryption",
        icon: <Eye size={15} weight="bold" />,
        onSelect: onToggleAuditor,
      },
      {
        id: "act-csv",
        group: "Quick actions",
        label: "Export reconciled audit CSV",
        hint: "Download ledger report",
        icon: <DownloadSimple size={15} weight="regular" />,
        onSelect: onExportCsv,
      },
      {
        id: "act-passkey",
        group: "Quick actions",
        label: "Passkey Smart Account & sandbox",
        hint: "WebAuthn P-256 · stellar-accounts v0.8.0",
        icon: <Fingerprint size={15} weight="regular" />,
        onSelect: onOpenPasskey,
      },
      {
        id: "act-sync",
        group: "Quick actions",
        label: "Re-sync Stellar Protocol 30 Testnet",
        hint: snapshot ? `Ledger #${snapshot.latestLedger}` : "Fetch latest events",
        icon: <ArrowsClockwise size={15} weight="regular" />,
        onSelect: onSync,
      },
    ];

    if (snapshot) {
      for (const inv of snapshot.invoices.slice(0, 8)) {
        base.push({
          id: `inv-${inv.id.toString()}`,
          group: "Invoices",
          label: `Invoice #${inv.id.toString()} — ${inv.memoLabel}`,
          hint: formatUsdc(inv.effectivePaidAmount > 0n ? inv.effectivePaidAmount : inv.expectedAmount),
          icon: <Receipt size={15} weight="regular" />,
          onSelect: () => onInspectInvoice(inv),
        });
      }
    }
    return base;
  }, [
    snapshot,
    auditorUnlocked,
    onNavigate,
    onToggleAuditor,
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

  const groups: Array<"Workspaces" | "Quick actions" | "Invoices"> = [
    "Workspaces",
    "Quick actions",
    "Invoices",
  ];

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#141413]/25" />
        <DialogPrimitive.Content
          aria-label="Command menu"
          onKeyDown={handleKeyDown}
          className="vire-command-content fixed left-1/2 top-[14vh] z-50 w-[calc(100%-2rem)] max-w-[540px] overflow-hidden rounded-[12px] bg-white shadow-[var(--shadow-dialog)] focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Vire Command Palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Navigate workspaces, inspect invoices, or toggle Auditor X-Ray view.
          </DialogPrimitive.Description>

          <div className="flex items-center gap-2.5 border-b border-[#141413]/[0.07] px-4 py-3">
            <MagnifyingGlass size={16} weight="bold" className="shrink-0 text-[#7A7974]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to workspace, invoice #1001, or action…"
              className="w-full bg-transparent text-[13.5px] text-[#141413] placeholder:text-[#9A9993] focus:outline-none"
            />
            <kbd className="rounded-[5px] bg-[#F3F2EE] px-1.5 py-0.5 font-mono text-[10px] text-[#7A7974]">
              ESC
            </kbd>
          </div>

          <div className="max-h-[340px] overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#7A7974]">
                No matching workspace, action, or invoice.
              </div>
            ) : (
              groups.map((group) => {
                const groupItems = filtered.filter((i) => i.group === group);
                if (groupItems.length === 0) return null;
                return (
                  <div key={group} className="mb-1.5 last:mb-0">
                    <p className="px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[#9A9993]">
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
                            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[7px] px-2.5 py-2 text-left text-[13px]",
                            isActive
                              ? "bg-[#F3F2EE] text-[#141413]"
                              : "text-[#52514D] hover:bg-[#F7F6F2]",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className="shrink-0 text-[#7A7974]">{item.icon}</span>
                            <span className="truncate font-medium">{item.label}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {item.hint && (
                              <span className="font-mono text-[11px] text-[#7A7974]">
                                {item.hint}
                              </span>
                            )}
                            {item.shortcut && (
                              <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#52514D] shadow-[0_0_0_1px_rgba(20,20,19,0.08)]">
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
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
