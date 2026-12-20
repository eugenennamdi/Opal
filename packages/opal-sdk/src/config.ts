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
  const frac = abs % USDC_SCALE;
  const fracStr = frac.toString().padStart(USDC_DECIMALS, "0").slice(0, decimals);
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}$${wholeFormatted}.${fracStr}`;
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
  const s = String(amount).trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) {
    throw new Error(`Invalid USDC amount: "${amount}"`);
  }
  const [whole, frac = ""] = s.split(".");
  if (frac.length > USDC_DECIMALS) {
    throw new Error(`USDC supports at most ${USDC_DECIMALS} decimal places: "${amount}"`);
  }
  const padded = (frac + "0000000").slice(0, USDC_DECIMALS);
  return BigInt(whole!) * USDC_SCALE + BigInt(padded);
}
