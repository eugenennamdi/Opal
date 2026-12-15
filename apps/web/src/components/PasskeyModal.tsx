import React, { useState } from "react";
import { Fingerprint, Key, ShieldCheck } from "@phosphor-icons/react";
import {
  connectPasskeySmartAccount,
  createPasskeySmartAccount,
  type ConnectedPasskeyWallet,
} from "@vire/sdk";
import {
  Button,
  CopyChip,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  FieldLabel,
  Input,
  Tag,
} from "./ui/primitives";

export function PasskeyModal({
  open,
  onClose,
  connectedWallet,
  onConnected,
  onDisconnect,
}: {
  open: boolean;
  onClose: () => void;
  connectedWallet: ConnectedPasskeyWallet | null;
  onConnected: (wallet: ConnectedPasskeyWallet) => void;
  onDisconnect: () => void;
}) {
  const [label, setLabel] = useState("finance@meridian.studio");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      const wallet = await createPasskeySmartAccount(label.trim() || "vire-user");
      onConnected(wallet);
    } catch (err) {
      setError(String((err as Error)?.message ?? err));
    } finally {
      setBusy(false);
    }
  };

  const handleConnect = async () => {
    setBusy(true);
    setError(null);
    try {
      const wallet = await connectPasskeySmartAccount();
      onConnected(wallet);
    } catch (err) {
      setError(String((err as Error)?.message ?? err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <div>
          <p className="text-xs font-medium text-[#7A7974]">Account Access</p>
          <DialogTitle className="mt-1">Sign in with FaceID or TouchID</DialogTitle>
          <DialogDescription>
            Create a seedless passkey account, or explore live Stellar Testnet transactions using
            the pre-funded interactive sandbox.
          </DialogDescription>
        </div>

        <div className="mt-5 space-y-4">
          <div className="vire-surface-subtle p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#141413]">
                Interactive Testnet Sandbox
              </span>
              <Tag tone="emerald" dot>
                {connectedWallet ? "Available" : "Active"}
              </Tag>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#52514D]">
              Pre-funded Meridian Labs accounts for the business owner, client, three team members,
              and accountant—running real live Stellar Testnet proofs with zero setup.
            </p>
          </div>

          {connectedWallet ? (
            <div className="rounded-[10px] bg-[#EAF5F0]/70 p-4 shadow-[inset_0_0_0_1px_rgba(14,111,78,0.16)]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0E6F4E]">
                  <ShieldCheck size={15} weight="bold" />
                  Passkey account connected
                </span>
                <Tag tone="emerald">Passkey</Tag>
              </div>

              <div className="mt-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#52514D]">Account ID</span>
                  <CopyChip value={connectedWallet.contractId} explorerKind="contract" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#52514D]">Private balance recovery key</span>
                  <CopyChip
                    value={connectedWallet.confidentialSkHex}
                    display={`${connectedWallet.confidentialSkHex.slice(0, 12)}…`}
                  />
                </div>
              </div>

              <p className="mt-3 text-[11.5px] leading-relaxed text-[#52514D]">
                Save your private balance recovery key somewhere safe—it lets you decrypt your
                private payroll history on a new device.
              </p>

              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={onDisconnect}
                className="mt-3.5 w-full"
              >
                Switch back to sandbox
              </Button>
            </div>
          ) : (
            <div className="rounded-[10px] bg-white p-4 shadow-[inset_0_0_0_1px_rgba(20,20,19,0.08)]">
              <div className="flex items-center gap-2">
                <Fingerprint size={16} weight="bold" className="text-[#141413]" />
                <span className="text-[13px] font-medium text-[#141413]">
                  Create your own passkey account
                </span>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-[#52514D]">
                Zero seed phrases and zero gas fees—backed by Stellar Smart Account Kit and
                sponsored via OpenZeppelin Relayer Channels.
              </p>

              <div className="mt-3.5">
                <FieldLabel>Work email or account label</FieldLabel>
                <Input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="font-mono"
                />
              </div>

              {error && (
                <p className="mt-2.5 rounded-[7px] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
                  {error}
                </p>
              )}

              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <Button type="button" variant="default" disabled={busy} onClick={handleCreate}>
                  <Fingerprint size={14} weight="bold" />
                  {busy ? "Creating…" : "Create passkey"}
                </Button>
                <Button type="button" variant="secondary" disabled={busy} onClick={handleConnect}>
                  <Key size={14} weight="bold" />
                  Sign in
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
