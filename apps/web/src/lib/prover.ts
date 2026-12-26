/**
 * Browser UltraHonk WASM prover pool (`@aztec/bb.js` via native ESM static assets).
 *
 * Keeps compiled Noir circuits and Barretenberg backends warm across consecutive
 * operations (e.g., paying multiple employees in one payroll run in ~2.7s each).
 */
import { CircuitProver, setUltraHonkBackendLoader } from "@opal/sdk";
import type { CompiledCircuit } from "@noir-lang/noir_js";

let loaderRegistered = false;

function ensureBrowserBbLoader(): void {
  if (loaderRegistered) return;
  loaderRegistered = true;
  setUltraHonkBackendLoader(async () => {
    // Pass full runtime URL so Vite dev doesn't rewrite `/bb/index.js` into `?import` (zero unsafe-eval)
    const bbUrl = new URL("/bb/index.js", window.location.origin).href;
    const mod = (await import(/* @vite-ignore */ bbUrl)) as {
      UltraHonkBackend: unknown;
    };
    return mod.UltraHonkBackend as never;
  });
}

type BrowserCircuitKey = "register" | "transfer" | "withdraw" | "disclose_recipient";

const CIRCUIT_URLS: Record<BrowserCircuitKey, string> = {
  register: "/circuits/register.json",
  transfer: "/circuits/transfer.json",
  withdraw: "/circuits/withdraw.json",
  disclose_recipient: "/circuits/disclosure/disclose_recipient.json",
};

const proverCache = new Map<BrowserCircuitKey, Promise<CircuitProver>>();
let discloseRecipientVkCache: Promise<{ vkBase64: string; pinnedVk: Uint8Array; zk: boolean }> | null = null;

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function getBrowserProverCapabilities(): {
  crossOriginIsolated: boolean;
  sharedArrayBuffer: boolean;
  threads: number;
} {
  return {
    crossOriginIsolated: typeof window !== "undefined" && Boolean(window.crossOriginIsolated),
    sharedArrayBuffer: typeof SharedArrayBuffer !== "undefined",
    threads: typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4,
  };
}

export async function getBrowserProver(key: BrowserCircuitKey): Promise<CircuitProver> {
  ensureBrowserBbLoader();
  let pending = proverCache.get(key);
  if (!pending) {
    pending = (async () => {
      const res = await fetch(CIRCUIT_URLS[key]);
      if (!res.ok) {
        throw new Error(`Failed to fetch Noir circuit ${key} (${res.status})`);
      }
      const circuit = (await res.json()) as CompiledCircuit;
      return new CircuitProver(circuit, { zk: key === "disclose_recipient" });
    })().catch((err) => {
      proverCache.delete(key);
      throw err;
    });
    proverCache.set(key, pending);
  }
  return pending;
}

export async function getDiscloseRecipientVkPin(): Promise<{
  vkBase64: string;
  pinnedVk: Uint8Array;
  zk: boolean;
}> {
  if (!discloseRecipientVkCache) {
    discloseRecipientVkCache = fetch("/circuits/disclosure/disclose_recipient.vk.json").then(
      async (r) => {
        if (!r.ok) throw new Error(`Failed to load disclosure VK pin (${r.status})`);
        const raw = (await r.json()) as { vkBase64: string; zk: boolean };
        return {
          vkBase64: raw.vkBase64,
          pinnedVk: base64ToBytes(raw.vkBase64),
          zk: raw.zk,
        };
      },
    ).catch((err) => {
      discloseRecipientVkCache = null;
      throw err;
    });
  }
  return discloseRecipientVkCache;
}
