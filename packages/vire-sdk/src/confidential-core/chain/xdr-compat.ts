/**
 * Minimal Protocol 30 (`@stellar/stellar-sdk@17.4` / `@stellar/js-xdr@5`) ScVal
 * reader helpers used by the confidential-core chain adapter.
 */
import type { xdr } from "@stellar/stellar-sdk";

export function isScvVoid(v: xdr.ScVal | undefined): boolean {
  return v === undefined || v.type === "scvVoid";
}

export function scvAsBytes(v: xdr.ScVal): Uint8Array {
  if (v.type !== "scvBytes") {
    throw new Error(`expected scvBytes, got ${v.type}`);
  }
  return new Uint8Array(v.bytes.toBytes());
}

export function scvAsSymbol(v: xdr.ScVal): string {
  if (v.type !== "scvSymbol") {
    throw new Error(`expected scvSymbol, got ${v.type}`);
  }
  return v.sym.toString();
}

export function scvAsU32(v: xdr.ScVal): number {
  if (v.type !== "scvU32") {
    throw new Error(`expected scvU32, got ${v.type}`);
  }
  return v.u32;
}

export function scvAsBool(v: xdr.ScVal): boolean {
  if (v.type !== "scvBool") {
    throw new Error(`expected scvBool, got ${v.type}`);
  }
  return v.b;
}

export function scvAsVec(v: xdr.ScVal | undefined): xdr.ScVal[] | undefined {
  if (!v || v.type !== "scvVec") return undefined;
  return v.vec ?? [];
}

export function scvAsMap(v: xdr.ScVal): xdr.ScMapEntry[] | undefined {
  if (v.type !== "scvMap") return undefined;
  return v.map ?? [];
}
