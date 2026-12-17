// Node-only circuit & VK loaders + JSON store (for CLI / deploy / verify scripts)
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CompiledCircuit } from "@noir-lang/noir_js";
import type { CircuitName } from "./confidential-core/proving/artifacts.js";

export * from "./index.js";
export { loadCircuit } from "./confidential-core/proving/artifacts.js";
export type { CircuitName } from "./confidential-core/proving/artifacts.js";
export { JsonFileStore } from "./confidential-core/state/json-store.js";

const CIRCUITS_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "circuits");

export function loadVk(name: CircuitName): Uint8Array {
  return new Uint8Array(readFileSync(join(CIRCUITS_ROOT, "vks", `${name}.vk.bin`)));
}

export function loadDisclosureCircuit(name: "disclose_recipient" | "disclose_sender"): CompiledCircuit {
  return JSON.parse(
    readFileSync(join(CIRCUITS_ROOT, "disclosure", `${name}.json`), "utf8"),
  ) as CompiledCircuit;
}

export function loadDisclosureVkPin(name: "disclose_recipient" | "disclose_sender"): {
  vkBase64: string;
  pinnedVk: Uint8Array;
  zk: boolean;
} {
  const raw = JSON.parse(
    readFileSync(join(CIRCUITS_ROOT, "disclosure", `${name}.vk.json`), "utf8"),
  ) as { vkBase64: string; zk: boolean };
  return {
    vkBase64: raw.vkBase64,
    pinnedVk: new Uint8Array(Buffer.from(raw.vkBase64, "base64")),
    zk: raw.zk,
  };
}
