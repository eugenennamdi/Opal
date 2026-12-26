export interface OpalContracts {
  underlyingAssetCode: string;
  underlyingIssuer: string;
  underlyingSac: string;
  verifier: string;
  auditor: string;
  factory: string;
  allowlist: string;
  confidentialToken: string;
  vault: string;
}

export interface OpalSandboxActors {
  company: { name: string; publicKey: string; secretKey: string; confidentialSkHex: string };
  customer: { name: string; publicKey: string; secretKey: string };
  employees: Array<{
    name: string;
    role: string;
    publicKey: string;
    secretKey: string;
    confidentialSkHex: string;
  }>;
  auditor: {
    auditorId: number;
    publicKeyHex: string;
    viewKeyHex: string;
  };
}

export interface OpalDeployment {
  network: "testnet";
  protocolVersion: number;
  rpcUrl: string;
  networkPassphrase: string;
  friendbotUrl: string;
  startLedger: number;
  auditorId: number;
  contracts: OpalContracts;
  sandbox: OpalSandboxActors;
  seedTxHashes?: Record<string, string>;
}

export const STELLAR_TESTNET = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
  friendbotUrl: "https://friendbot.stellar.org",
  explorerBaseUrl: "https://stellar.expert/explorer/testnet",
} as const;

export const USDC_DECIMALS = 7;
export const USDC_SCALE = 10_000_000n;

export function formatUsdc(stroops: bigint, decimals = 2): string {
  const neg = stroops < 0n;
  const abs = neg ? -stroops : stroops;
  const whole = abs / USDC_SCALE;
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const clampedDecimals = Math.max(0, Math.min(USDC_DECIMALS, Math.trunc(decimals)));
  if (clampedDecimals === 0) {
    return `${neg ? "-" : ""}$${wholeFormatted}`;
  }
  const frac = abs % USDC_SCALE;
  const fracStr = frac.toString().padStart(USDC_DECIMALS, "0").slice(0, clampedDecimals);
  return `${neg ? "-" : ""}$${wholeFormatted}.${fracStr}`;
}

/**
 * Formats USDC with at least 2 decimals, automatically expanding up to 7 decimals
 * when non-zero sub-cent stroops are present (so a 1-stroop variance never prints "$0.00").
 */
export function formatUsdcExact(stroops: bigint): string {
  const neg = stroops < 0n;
  const abs = neg ? -stroops : stroops;
  const whole = abs / USDC_SCALE;
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fracFull = (abs % USDC_SCALE).toString().padStart(USDC_DECIMALS, "0");
  const trimmed = fracFull.replace(/0+$/, "");
  const frac = trimmed.length <= 2 ? fracFull.slice(0, 2) : trimmed;
  return `${neg ? "-" : ""}$${wholeFormatted}.${frac}`;
}

/**
 * Lossless BigInt-to-input decimal formatter (never uses IEEE-754 float division
 * and never rounds up past actual on-chain balance). Keeps at least 2 decimal
 * places and preserves sub-cent stroop precision when non-zero.
 */
export function formatUsdcInput(stroops: bigint): string {
  const safe = stroops < 0n ? 0n : stroops;
  const whole = safe / USDC_SCALE;
  const fracFull = (safe % USDC_SCALE).toString().padStart(USDC_DECIMALS, "0");
  const trimmed = fracFull.replace(/0+$/, "");
  const frac = trimmed.length <= 2 ? fracFull.slice(0, 2) : trimmed;
  return `${whole.toString()}.${frac}`;
}

export function parseUsdc(amount: string | number): bigint {
  let raw: string;
  if (typeof amount === "number") {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error(`Invalid USDC amount: "${amount}"`);
    }
    raw = amount.toFixed(USDC_DECIMALS).replace(/\.?0+$/, "") || "0";
  } else {
    raw = amount.trim();
  }
  // Allow optional leading `$` and standard comma grouping; reject malformed mid-string `$` or spaces
  const withoutDollar = raw.startsWith("$") ? raw.slice(1).trim() : raw;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(\.\d+)?$/.test(withoutDollar)) {
    throw new Error(`Invalid USDC amount: "${amount}"`);
  }
  const s = withoutDollar.replace(/,/g, "");
  const [whole, frac = ""] = s.split(".");
  if (frac.length > USDC_DECIMALS) {
    throw new Error(`USDC supports at most ${USDC_DECIMALS} decimal places: "${amount}"`);
  }
  const padded = (frac + "0000000").slice(0, USDC_DECIMALS);
  return BigInt(whole!) * USDC_SCALE + BigInt(padded);
}
