import { createSaucerSwap, type SwapQuote } from "@swarmex/saucerswap";

export const { supportedAssets } = createSaucerSwap({ network: "testnet" });
export type SupportedAsset = (typeof supportedAssets)[number];

export const supportedBySymbol = new Map<string, SupportedAsset>(
  supportedAssets.map((asset) => [asset.symbol, asset]),
);
export const supportedTokenIds = new Set<string>(
  supportedAssets.filter(({ native }) => !native).map(({ id }) => id),
);
export const maxHederaAmount = (1n << 63n) - 1n;

export function parseTokenUnits(
  amount: string,
  decimals: number,
): bigint | null {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(amount)) return null;
  const [whole = "0", fraction = ""] = amount.split(".");
  if (fraction.length > decimals) return null;
  const units = BigInt(`${whole}${fraction.padEnd(decimals, "0")}`);
  if (units <= 0n || units > maxHederaAmount) return null;
  return units;
}

export function isUsableLiveQuote(
  quote: SwapQuote | undefined,
  fromAsset: SupportedAsset,
  toAsset: SupportedAsset,
  expectedAmountUnits: bigint,
  nowMs: number,
): quote is SwapQuote & { mode: "exact-in" } {
  if (!quote || typeof quote !== "object") return false;
  if (quote.mode !== "exact-in") return false;
  if (quote.from !== fromAsset.symbol || quote.to !== toAsset.symbol) {
    return false;
  }
  const amountInUnits = parseTokenUnits(quote.amountIn, fromAsset.decimals);
  if (amountInUnits !== expectedAmountUnits) return false;
  const amountOutUnits = parseTokenUnits(quote.amountOut, toAsset.decimals);
  const minOutUnits = parseTokenUnits(quote.minAmountOut, toAsset.decimals);
  if (
    amountOutUnits === null ||
    minOutUnits === null ||
    minOutUnits > amountOutUnits
  ) {
    return false;
  }
  if (
    !Array.isArray(quote.route) ||
    quote.route.length < 2 ||
    quote.route[0] !== fromAsset.symbol ||
    quote.route[quote.route.length - 1] !== toAsset.symbol ||
    !quote.route.every((symbol) => supportedBySymbol.has(symbol))
  ) {
    return false;
  }
  const expiresAtMs = Date.parse(quote.expiresAt);
  return (
    typeof quote.expiresAt === "string" &&
    Number.isFinite(expiresAtMs) &&
    expiresAtMs > nowMs
  );
}

export function raceAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}
