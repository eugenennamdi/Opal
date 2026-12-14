import React, { useState } from "react";
import { Fingerprint, Key, ShieldCheck, X } from "@phosphor-icons/react";
import {
  connectPasskeySmartAccount,
  createPasskeySmartAccount,
  type ConnectedPasskeyWallet,
} from "@vire/sdk";
import { Badge, CopyChip } from "./UiPrimitives";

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

  if (!open) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]">
      <div className="vire-card animate-enter w-full max-w-lg p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#EAEAEA] pb-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#787774]">
              Protocol 27/30 Smart Account Kit
            </p>
            <h2 className="font-editorial mt-1 text-2xl font-medium text-[#111111]">
              Passkey Smart Account & Sandbox
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#787774] hover:bg-[#F7F6F3] hover:text-[#111111]"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="rounded-[8px] border border-[#EAEAEA] bg-[#F7F6F3] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#111111]">
                Interactive Protocol 30 Testnet Sandbox
              </span>
              <Badge tone="green">Active Default</Badge>
            </div>
            <p className="mt-1.5 text-xs text-[#5B5B57]">
              Pre-funded Testnet accounts for Meridian Labs, Northstar Corp, 3 team members, and the
              Company Auditor—running real client-side UltraHonk proofs on Stellar Testnet with zero
              extension setup.
            </p>
          </div>

          {connectedWallet ? (
            <div className="rounded-[8px] border border-[#D4E4D2] bg-[#EDF3EC]/50 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#346538]">
                  <ShieldCheck size={15} weight="bold" />
                  Passkey Smart Account Connected
                </span>
                <Badge tone="blue">WebAuthn P-256</Badge>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#5B5B57]">Smart Account (C...)</span>
                  <CopyChip value={connectedWallet.contractId} explorerKind="contract" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#5B5B57]">Confidential Recovery Seed</span>
                  <CopyChip
                    value={connectedWallet.confidentialSkHex}
                    display={`${connectedWallet.confidentialSkHex.slice(0, 10)}…`}
                  />
                </div>
              </div>
              <p className="mt-2.5 text-[11px] text-[#5B5B57]">
                Back up this recovery scalar: WebAuthn ECDSA assertions are non-deterministic, so
                your Grumpkin commitment openings derive from this local recovery seed.
              </p>
              <button
                type="button"
                onClick={onDisconnect}
                className="vire-btn-secondary mt-3 w-full py-2 text-xs"
              >
                Switch Back to Guided Sandbox
              </button>
            </div>
          ) : (
            <div className="rounded-[8px] border border-[#EAEAEA] bg-white p-4">
              <div className="flex items-center gap-2">
                <Fingerprint size={18} weight="bold" className="text-[#111111]" />
                <span className="text-sm font-semibold text-[#111111]">
                  Deploy Your Own Gasless Passkey Account
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#5B5B57]">
                Uses OpenZeppelin <code className="font-mono">stellar-accounts v0.8.0</code> +
                WebAuthn P-256 verifier on Testnet, sponsored gaslessly via OpenZeppelin Relayer
                Channels (benchmarked at <span className="font-mono">97.26M / 100M</span> CPU for
                single-signer confidential transfers).
              </p>
              <label className="mt-3 block text-xs font-medium text-[#4A4A47]">
                Passkey Account Label
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="mt-1 w-full rounded-[6px] border border-[#E2E2DE] bg-[#FBFBFA] px-3 py-2 font-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
                />
              </label>
              {error && (
                <p className="mt-2 rounded bg-[#FDEBEC] px-3 py-2 text-xs text-[#9F2F2D]">{error}</p>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreate}
                  className="vire-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2"
                >
                  <Fingerprint size={15} weight="bold" />
                  {busy ? "Deploying…" : "Create Passkey"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConnect}
                  className="vire-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2"
                >
                  <Key size={15} weight="bold" />
                  Reconnect Existing
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
