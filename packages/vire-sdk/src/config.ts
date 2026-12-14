export interface VireContracts {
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

export interface VireSandboxActors {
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

export interface VireDeployment {
  network: "testnet";
  protocolVersion: number;
  rpcUrl: string;
  networkPassphrase: string;
  friendbotUrl: string;
  startLedger: number;
  auditorId: number;
  contracts: VireContracts;
  sandbox: VireSandboxActors;
  seedTxHashes?: Record<string, string>;
}

export const STELLAR_TESTNET = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",
  friendbotUrl: "https://friendbot.stellar.org",
  explorerBaseUrl: "https://stellar.expert/explorer/testnet",
} as const;

/** Canonical OpenZeppelin Smart Account Kit v0.8.0 artifacts on Stellar Testnet. */
export const SMART_ACCOUNT_TESTNET = {
  accountWasmHash: "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  webauthnVerifier: "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
  ed25519Verifier: "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4",
  spendingLimitPolicy: "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5",
  thresholdPolicy: "CAZ2WFUDXGX265LOEARFEOYYUL6F4BYWXZLGUAWZNJY3MRFPNLSZVS4S",
  defaultRelayerProxy: "https://smart-account-relayer-proxy.sdf-ecosystem.workers.dev",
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

export function parseUsdc(amount: string | number): bigint {
  const s = String(amount).trim().replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) {
    throw new Error(`Invalid USDC amount: "${amount}"`);
  }
  const [whole, frac = ""] = s.split(".");
  const padded = (frac + "0000000").slice(0, USDC_DECIMALS);
  return BigInt(whole!) * USDC_SCALE + BigInt(padded);
}
