/**
 * High-level Confidential Token operations routed through `VireTransport`
 * (supporting both gasless OpenZeppelin Relayer Channels — including WebAuthn
 * Passkey Smart Accounts — and zero-key direct RPC fallback).
 */
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import {
  encodeRegisterData,
  encodeTransferData,
  encodeWithdrawData,
} from "./confidential-core/chain/payload.js";
import type { RegisterWitness } from "./confidential-core/witness/register.js";
import type { TransferWitness } from "./confidential-core/witness/transfer.js";
import type { WithdrawWitness } from "./confidential-core/witness/withdraw.js";
import type { TxExecutionMetrics, VireSigner, VireTransport } from "./transport.js";

export interface ConfidentialOpBase {
  transport: VireTransport;
  tokenContractId: string;
  signer: VireSigner;
  simulationSource?: string;
  preferRelayer?: boolean;
}

export async function invokeConfidentialRegister(
  params: ConfidentialOpBase & {
    account: string;
    auditorId: number;
    witness: RegisterWitness;
    proof: Uint8Array;
  },
): Promise<TxExecutionMetrics> {
  return params.transport.invokeContract({
    contractId: params.tokenContractId,
    method: "register",
    args: [
      new Address(params.account).toScVal(),
      xdr.ScVal.scvU32(params.auditorId),
      encodeRegisterData(params.witness, params.proof),
    ],
    signer: params.signer,
    simulationSource: params.simulationSource,
    preferRelayer: params.preferRelayer,
  });
}

export async function invokeConfidentialMerge(
  params: ConfidentialOpBase & { account: string },
): Promise<TxExecutionMetrics> {
  return params.transport.invokeContract({
    contractId: params.tokenContractId,
    method: "merge",
    args: [new Address(params.account).toScVal()],
    signer: params.signer,
    simulationSource: params.simulationSource,
    preferRelayer: params.preferRelayer,
  });
}

export async function invokeConfidentialTransfer(
  params: ConfidentialOpBase & {
    from: string;
    to: string;
    witness: TransferWitness;
    proof: Uint8Array;
  },
): Promise<TxExecutionMetrics> {
  return params.transport.invokeContract({
    contractId: params.tokenContractId,
    method: "confidential_transfer",
    args: [
      new Address(params.from).toScVal(),
      new Address(params.to).toScVal(),
      encodeTransferData(params.witness, params.proof),
    ],
    signer: params.signer,
    simulationSource: params.simulationSource,
    preferRelayer: params.preferRelayer,
  });
}

export async function invokeConfidentialWithdraw(
  params: ConfidentialOpBase & {
    from: string;
    to: string;
    amount: bigint;
    witness: WithdrawWitness;
    proof: Uint8Array;
  },
): Promise<TxExecutionMetrics> {
  return params.transport.invokeContract({
    contractId: params.tokenContractId,
    method: "withdraw",
    args: [
      new Address(params.from).toScVal(),
      new Address(params.to).toScVal(),
      nativeToScVal(params.amount, { type: "i128" }),
      encodeWithdrawData(params.witness, params.proof),
    ],
    signer: params.signer,
    simulationSource: params.simulationSource,
    preferRelayer: params.preferRelayer,
  });
}
