/**
 * Protocol 30 CAP-84 Muxed Contract Address (`W...`) utilities and surgical
 * SAC `to_muxed_id` event parsing.
 */
import {
  Address,
  encodeMuxedContractAddress,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { cursorLedger, resolveSafeStartLedger } from "./confidential-core/chain/events.js";

export interface MuxedDepositEvent {
  txHash: string;
  ledger: number;
  from: string;
  toContract: string;
  invoiceId: bigint;
  amount: bigint;
  createdAt?: string;
}

/**
 * Encodes a Protocol 30 CAP-84 `W...` muxed contract address pairing `vaultContractId`
 * (`C...`) with a 64-bit `invoiceId`. Any standard Stellar wallet or exchange can send
 * underlying tokens directly to this address with zero custom contract integration.
 */
export function encodeInvoiceAddress(vaultContractId: string, invoiceId: bigint | number | string): string {
  const id = BigInt(invoiceId);
  if (id <= 0n || id > 0xffff_ffff_ffff_ffffn) {
    throw new Error(`invoiceId must fit in u64 (> 0): ${invoiceId}`);
  }
  return encodeMuxedContractAddress(vaultContractId, id.toString());
}

/**
 * Decodes a CAP-84 `W...` address into its underlying `C...` contract address and `u64` invoice ID.
 */
export function decodeInvoiceAddress(muxedContractStrkey: string): {
  contractId: string;
  invoiceId: bigint;
} {
  const addr = Address.fromString(muxedContractStrkey);
  const scVal = addr.toScVal();
  if (scVal.type !== "scvAddress" || scVal.address.type !== "scAddressTypeMuxedContract") {
    throw new Error(`Expected Protocol 30 CAP-84 muxed contract (W...) address, got ${muxedContractStrkey}`);
  }
  const mc = scVal.address.muxedContract;
  const baseScAddr = xdr.ScAddress.scAddressTypeContract(mc.contractId);
  return {
    contractId: Address.fromScAddress(baseScAddr).toString(),
    invoiceId: BigInt(mc.id.toString()),
  };
}

/**
 * Queries the underlying SAC contract's `transfer` events filtered specifically to
 * transfers whose destination is `vaultContractId`, returning every CAP-84
 * `to_muxed_id` invoice settlement (both raw wallet transfers and hosted `pay_invoice`).
 */
export async function fetchMuxedDeposits(
  server: rpc.Server,
  params: {
    underlyingSac: string;
    vaultContractId: string;
    startLedger: number;
    limit?: number;
  },
): Promise<MuxedDepositEvent[]> {
  const transferSym = xdr.ScVal.scvSymbol("transfer").toXDR("base64");
  const vaultScVal = Address.fromString(params.vaultContractId).toScVal().toXDR("base64");
  const limit = params.limit ?? 200;
  const { effectiveStartLedger } = await resolveSafeStartLedger(server, params.startLedger);

  const deposits: MuxedDepositEvent[] = [];
  let cursor: string | undefined;

  // Soroban RPC scans a bounded ~10k ledger window per request, so a short or empty
  // page does NOT mean we reached the chain head. Page until cursor reaches latestLedger.
  for (let page = 0; page < 100; page++) {
    const req: rpc.Api.GetEventsRequest = cursor
      ? {
          cursor,
          filters: [
            {
              type: "contract",
              contractIds: [params.underlyingSac],
              topics: [[transferSym, "*", vaultScVal, "*"]],
            },
          ],
          limit,
        }
      : {
          startLedger: effectiveStartLedger,
          filters: [
            {
              type: "contract",
              contractIds: [params.underlyingSac],
              topics: [[transferSym, "*", vaultScVal, "*"]],
            },
          ],
          limit,
        };

    const res = await server.getEvents(req);
    const events = res.events ?? [];
    for (const ev of events) {
      try {
        const val = scValToNative(ev.value);
        if (val && typeof val === "object" && "to_muxed_id" in val && "amount" in val) {
          const from = ev.topic[1] ? Address.fromScVal(ev.topic[1]).toString() : "unknown";
          deposits.push({
            txHash: ev.txHash,
            ledger: ev.ledger,
            from,
            toContract: params.vaultContractId,
            invoiceId: BigInt(val.to_muxed_id),
            amount: BigInt(val.amount),
            createdAt: ev.ledgerClosedAt,
          });
        }
      } catch {
        // Ignore non-muxed transfer payloads
      }
    }
    const prevCursor = cursor;
    if (!res.cursor) break;
    if (events.length < limit && cursorLedger(res.cursor) >= res.latestLedger) break;
    if (res.cursor === prevCursor) break;
    cursor = res.cursor;
  }

  return deposits;
}
