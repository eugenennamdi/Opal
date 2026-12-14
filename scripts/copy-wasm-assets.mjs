#!/usr/bin/env node
/**
 * Copies browser-required WASM & Noir circuit assets into `apps/web/public/`
 * so `@aztec/bb.js` (native ESM workers), `@noir-lang` ACVM/ABI WASMs, and the
 * pinned Noir circuits are served cleanly under COOP/COEP headers.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PUB = join(ROOT, "apps/web/public");
const BB_SRC = join(ROOT, "node_modules/@aztec/bb.js/dest/browser");
const CIRCUITS_SRC = join(ROOT, "packages/vire-sdk/circuits");
const NOIR_ROOT = join(ROOT, "node_modules/@noir-lang");

mkdirSync(join(PUB, "bb"), { recursive: true });
mkdirSync(join(PUB, "circuits/disclosure"), { recursive: true });

if (!existsSync(BB_SRC)) {
  throw new Error(`Missing @aztec/bb.js browser dist at ${BB_SRC}. Run npm install first.`);
}
cpSync(BB_SRC, join(PUB, "bb"), { recursive: true });

for (const file of ["register.json", "transfer.json", "withdraw.json"]) {
  cpSync(join(CIRCUITS_SRC, file), join(PUB, "circuits", file));
}
for (const file of [
  "disclose_recipient.json",
  "disclose_recipient.vk.json",
  "disclose_sender.json",
  "disclose_sender.vk.json",
]) {
  cpSync(join(CIRCUITS_SRC, "disclosure", file), join(PUB, "circuits/disclosure", file));
}

// Copy @noir-lang WASM binaries expected next to bundled app scripts
const wasmFiles = [
  join(NOIR_ROOT, "acvm_js/web/acvm_js_bg.wasm"),
  join(NOIR_ROOT, "noirc_abi/web/noirc_abi_wasm_bg.wasm"),
];
for (const src of wasmFiles) {
  if (!existsSync(src)) {
    throw new Error(`Missing Noir WASM binary: ${src}`);
  }
  const base = src.split("/").pop();
  cpSync(src, join(PUB, base));
}

console.log("✓ Copied bb.js browser workers, Noir WASMs, and pinned circuits to apps/web/public/");
