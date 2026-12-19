import React, { useState } from "react";
import { ArrowUpRight, Fingerprint, Key, PaperPlaneTilt, ShieldCheck } from "@phosphor-icons/react";
import {
  STELLAR_TESTNET,
  connectPasskeySmartAccount,
  createPasskeySmartAccount,
  type ConnectedPasskeyWallet,
  type OpalPasskeyOptions,
  type SubmissionMode,
} from "@opal/sdk";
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

export interface PasskeyPaymentReceipt {
  txHash: string;
  invoiceId: bigint;
  muxedAddress: string;
  cpuInsns?: number;
  mode: SubmissionMode;
}

export function PasskeyModal({
  open,
  onClose,
  submissionMode,
  passkeyOptions,
  connectedWallet,
  onConnected,
  onDisconnect,
  onTestPasskeyPayment,
}: {
  open: boolean;
  onClose: () => void;
  submissionMode: SubmissionMode;
  passkeyOptions: OpalPasskeyOptions;
  connectedWallet: ConnectedPasskeyWallet | null;
  onConnected: (wallet: ConnectedPasskeyWallet) => void;
  onDisconnect: () => void;
  onTestPasskeyPayment: (
    wallet: ConnectedPasskeyWallet,
    onProgress: (step: string) => void,
  ) => Promise<PasskeyPaymentReceipt>;
}) {
  const [label, setLabel] = useState("finance@opal.studio");
  const [busy, setBusy] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [statusStep, setStatusStep] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PasskeyPaymentReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    setReceipt(null);
    try {
      const wallet = await createPasskeySmartAccount(label.trim() || "opal-user", passkeyOptions);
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
    setReceipt(null);
    try {
      const wallet = await connectPasskeySmartAccount(passkeyOptions);
      onConnected(wallet);
    } catch (err) {
      setError(String((err as Error)?.message ?? err));
    } finally {
      setBusy(false);
    }
  };

  const handleLivePayment = async () => {
    if (!connectedWallet) return;
    setPayBusy(true);
    setError(null);
    setReceipt(null);
    setStatusStep("Preparing live CAP-84 Passkey transaction…");
    try {
      const res = await onTestPasskeyPayment(connectedWallet, (step) => setStatusStep(step));
      setReceipt(res);
    } catch (err) {
      setError(String((err as Error)?.message ?? err));
    } finally {
      setPayBusy(false);
      setStatusStep(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <div>
          <p className="text-xs font-medium text-[#667085]">Account Access</p>
          <DialogTitle className="mt-1">Sign in with FaceID or TouchID</DialogTitle>
          <DialogDescription>
            Deploy a seedless Stellar Smart Account on Testnet, sign a live CAP-84 invoice payment
            with device biometrics, or explore with the pre-funded sandbox.
          </DialogDescription>
        </div>

        <div className="mt-5 space-y-4">
          <div className="opal-surface-subtle p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#0B0D11]">
                Opal Interactive Testnet Sandbox
              </span>
              <Tag tone="emerald" dot>
                {connectedWallet ? "Available" : "Active"}
              </Tag>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#475467]">
              Pre-funded accounts for Opal Treasury, client checkout, three team members, and the
              read-only auditor running live Stellar Testnet proofs with zero setup.
            </p>
            <div className="mt-2.5 flex items-center justify-between border-t border-[#0B0D11]/[0.06] pt-2.5 text-[11px] text-[#667085]">
              <span>Submission rail</span>
              <span className="font-mono text-[#0B0D11]">
                {submissionMode === "relayer"
                  ? "OZ Relayer Channels · Gasless"
                  : "Local Testnet RPC · Sponsored"}
              </span>
            </div>
          </div>

          {connectedWallet ? (
            <div className="rounded-[11px] bg-[#EDF7F6]/80 p-4 shadow-[inset_0_0_0_1px_rgba(10,107,99,0.18)]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0A6B63]">
                  <ShieldCheck size={15} weight="bold" />
                  Passkey Smart Account connected
                </span>
                <Tag tone="emerald">
                  {connectedWallet.submissionMode === "relayer" ? "Gasless" : "Testnet RPC"}
                </Tag>
              </div>

              <div className="mt-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#475467]">Smart Account ID</span>
                  <CopyChip value={connectedWallet.contractId} explorerKind="contract" />
                </div>
                {connectedWallet.deployTxHash && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#475467]">Deployment receipt</span>
                    <CopyChip value={connectedWallet.deployTxHash} explorerKind="tx" />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#475467]">Private balance recovery key</span>
                  <CopyChip
                    value={connectedWallet.confidentialSkHex}
                    display={`${connectedWallet.confidentialSkHex.slice(0, 12)}…`}
                  />
                </div>
              </div>

              <p className="mt-3 text-[11.5px] leading-relaxed text-[#475467]">
                Save your recovery key somewhere safe to decrypt private payroll history on another
                device. Test your Passkey below by signing a real $10.00 CAP-84 invoice payment on
                Stellar Testnet.
              </p>

              {statusStep && (
                <p className="mt-3 rounded-[8px] bg-white/90 px-3 py-2 text-xs text-[#0B0D11] shadow-[inset_0_0_0_1px_rgba(11,13,17,0.07)]">
                  {statusStep}
                </p>
              )}

              {error && (
                <p className="mt-3 rounded-[8px] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
                  {error}
                </p>
              )}

              {receipt && (
                <div className="mt-3 space-y-2 rounded-[9px] bg-white p-3 text-xs shadow-[inset_0_0_0_1px_rgba(10,107,99,0.2)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#0A6B63]">
                      Passkey payment settled ($10.00)
                    </span>
                    {receipt.cpuInsns && (
                      <span className="font-mono text-[10.5px] text-[#667085]">
                        {(receipt.cpuInsns / 1_000_000).toFixed(2)}M CPU
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#475467]">
                    <span className="font-mono">Invoice #{receipt.invoiceId.toString()}</span>
                    <a
                      href={`${STELLAR_TESTNET.explorerBaseUrl}/tx/${receipt.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#0B0D11] underline underline-offset-2 hover:text-[#0A6B63]"
                    >
                      Stellar Expert
                      <ArrowUpRight size={11} weight="bold" />
                    </a>
                  </div>
                </div>
              )}

              <div className="mt-3.5 space-y-2">
                <Button
                  type="button"
                  variant="default"
                  size="md"
                  disabled={payBusy}
                  onClick={() => void handleLivePayment()}
                  className="w-full"
                >
                  <PaperPlaneTilt size={14} weight="bold" />
                  {payBusy ? "Signing with Passkey…" : "Sign live $10 CAP-84 payment with Passkey"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={payBusy}
                  onClick={onDisconnect}
                  className="w-full"
                >
                  Switch back to sandbox
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-[11px] bg-white p-4 shadow-[inset_0_0_0_1px_rgba(11,13,17,0.08)]">
              <div className="flex items-center gap-2">
                <Fingerprint size={16} weight="bold" className="text-[#0B0D11]" />
                <span className="text-[13px] font-medium text-[#0B0D11]">
                  Create your own passkey account
                </span>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-[#475467]">
                Zero seed phrases and zero manual gas setup, protected by WebAuthn P-256 biometrics
                and OpenZeppelin Smart Account Kit on Stellar Protocol 30.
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
                <p className="mt-2.5 rounded-[8px] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
                  {error}
                </p>
              )}

              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <Button type="button" variant="default" disabled={busy} onClick={handleCreate}>
                  <Fingerprint size={14} weight="bold" />
                  {busy ? "Deploying…" : "Create passkey"}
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
