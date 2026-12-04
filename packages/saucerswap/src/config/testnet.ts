// IDs: official deployment table and test API; see docs/research/saucerswap-testnet.md.
export const TESTNET = Object.freeze({
  chainId: "0x128",
  rpc: "https://testnet.hashio.io/api",
  mirror: "https://testnet.mirrornode.hedera.com/api/v1",
  router: "0.0.1414040",
  quoter: "0.0.1390002",
  factory: "0.0.1197038",
});

export function address(id: string): string {
  if (!/^0\.0\.[1-9]\d*$/.test(id))
    throw new Error(`Invalid numeric ID: ${id}`);
  return `0x${BigInt(id.slice(4)).toString(16).padStart(40, "0")}`;
}

export type TokenSymbol = "HBAR" | "WHBAR" | "SAUCE" | "USDC";

export interface Asset {
  symbol: TokenSymbol;
  id: string;
  decimals: number;
  native: boolean;
}

export const ASSETS: Readonly<Record<string, Asset>> = Object.freeze({
  HBAR: { symbol: "HBAR", id: "0.0.15058", decimals: 8, native: true },
  WHBAR: { symbol: "WHBAR", id: "0.0.15058", decimals: 8, native: false },
  SAUCE: { symbol: "SAUCE", id: "0.0.1183558", decimals: 6, native: false },
  USDC: { symbol: "USDC", id: "0.0.5449", decimals: 6, native: false },
});

export function asset(value: string): Asset {
  const found =
    (Object.hasOwn(ASSETS, value.toUpperCase())
      ? ASSETS[value.toUpperCase()]
      : undefined) ??
    Object.values(ASSETS).find((a) => a.id === value && !a.native);
  if (!found)
    throw new Error(
      "Supported assets: HBAR, WHBAR, SAUCE, USDC (testnet IDs only).",
    );
  return found;
}
