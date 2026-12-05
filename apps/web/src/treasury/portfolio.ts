import { balanceUnits, readTestnetBalances } from "../wallet/testnet-balances";

const pricesUrl = "https://test-api.saucerswap.finance/tokens";
const usdScale = 100_000_000n;

const knownTestnetSymbols: Readonly<Record<string, string>> = {
  "0.0.15058": "WHBAR",
  "0.0.1183558": "SAUCE",
  "0.0.5449": "USDC",
};

export type Portfolio = Readonly<{
  usd: number;
  diamonds: bigint;
  goldBars: bigint;
  unpriced: readonly string[];
}>;

export type TokenHolding = Readonly<{
  tokenId: string;
  symbol: string;
  balance: bigint;
  decimals: number | null;
  quantityText: string;
  priceUsd: number | null;
  usdValue: number | null;
}>;

export type PortfolioDetails = Readonly<{
  portfolio: Portfolio;
  holdings: readonly TokenHolding[];
}>;

type Price = {
  id: string;
  decimals: number;
  priceUsd: number;
  symbol?: string;
  name?: string;
};
type Holding = { token_id: string; balance: bigint | number | string };

function isUsablePrice(
  price: Price | undefined,
): price is Price & { decimals: number; priceUsd: number } {
  if (!price) return false;
  if (
    !Number.isInteger(price.decimals) ||
    price.decimals < 0 ||
    price.decimals > 18 ||
    !Number.isFinite(price.priceUsd) ||
    price.priceUsd <= 0
  ) {
    return false;
  }
  const scaledPrice = Math.round(price.priceUsd * Number(usdScale));
  return Number.isSafeInteger(scaledPrice) && scaledPrice > 0;
}

/** Formats raw integer token units with fixed-point BigInt division. */
export function formatTokenQuantity(balance: bigint, decimals: number): string {
  if (decimals <= 0) return balance.toLocaleString("en-US");
  const scale = 10n ** BigInt(decimals);
  const whole = balance / scale;
  const fraction = balance % scale;
  const wholeText = whole.toLocaleString("en-US");
  if (fraction === 0n) return wholeText;
  const padded = fraction.toString().padStart(decimals, "0").slice(0, 4);
  const trimmed = padded.replace(/0+$/, "");
  return trimmed ? `${wholeText}.${trimmed}` : wholeText;
}

/** Extracts held HTS tokens (excluding native HBAR) with SaucerSwap USD pricing. */
export function extractTokenHoldings(
  tokens: readonly Holding[],
  prices: readonly Price[],
): readonly TokenHolding[] {
  const byId = new Map(prices.map((price) => [price.id, price]));
  const result: TokenHolding[] = [];

  for (const holding of tokens) {
    const amount = balanceUnits(holding.balance);
    if (amount === 0n) continue;
    const price = byId.get(holding.token_id);
    const symbol =
      price?.symbol?.trim() ||
      knownTestnetSymbols[holding.token_id] ||
      holding.token_id;
    const validDecimals =
      price &&
      Number.isInteger(price.decimals) &&
      price.decimals >= 0 &&
      price.decimals <= 18
        ? price.decimals
        : null;
    const quantityText =
      validDecimals !== null
        ? formatTokenQuantity(amount, validDecimals)
        : amount.toLocaleString("en-US");

    if (!isUsablePrice(price)) {
      result.push({
        tokenId: holding.token_id,
        symbol,
        balance: amount,
        decimals: validDecimals,
        quantityText,
        priceUsd: null,
        usdValue: null,
      });
      continue;
    }

    const scaledPrice = BigInt(Math.round(price.priceUsd * Number(usdScale)));
    const scaledValue = (amount * scaledPrice) / 10n ** BigInt(price.decimals);
    result.push({
      tokenId: holding.token_id,
      symbol,
      balance: amount,
      decimals: price.decimals,
      quantityText,
      priceUsd: price.priceUsd,
      usdValue: Number(scaledValue) / Number(usdScale),
    });
  }

  return result.sort((a, b) => {
    if (a.usdValue !== null && b.usdValue !== null) {
      return b.usdValue - a.usdValue || a.tokenId.localeCompare(b.tokenId);
    }
    if (a.usdValue !== null) return -1;
    if (b.usdValue !== null) return 1;
    return a.tokenId.localeCompare(b.tokenId);
  });
}

/** Fixed-point USD arithmetic: floor denominations after adding priced holdings. */
export function valuePortfolio(
  tinybars: bigint | number | string,
  tokens: readonly Holding[],
  prices: readonly Price[],
): Portfolio {
  const byId = new Map(prices.map((price) => [price.id, price]));
  let total = 0n;
  const unpriced: string[] = [];
  for (const holding of [{ token_id: "HBAR", balance: tinybars }, ...tokens]) {
    const amount = balanceUnits(holding.balance);
    if (amount === 0n) continue;
    // Native HBAR uses reviewed testnet WHBAR, never an untrusted symbol match.
    const price = byId.get(
      holding.token_id === "HBAR" ? "0.0.15058" : holding.token_id,
    );
    if (!isUsablePrice(price)) {
      unpriced.push(holding.token_id);
      continue;
    }
    const scaledPrice = Math.round(price.priceUsd * Number(usdScale));
    total +=
      (amount * BigInt(scaledPrice)) /
      10n ** BigInt(holding.token_id === "HBAR" ? 8 : price.decimals);
  }
  const units = total / (10n * usdScale);
  return {
    usd: Number(total) / Number(usdScale),
    diamonds: units / 10n,
    goldBars: units % 10n,
    unpriced,
  };
}

async function fetchBalancesAndPrices(
  accountId: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
) {
  return Promise.all([
    readTestnetBalances(accountId, signal, request),
    request(pricesUrl, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    }).then((response) => {
      if (!response.ok)
        throw new Error(`Balance lookup failed (${response.status}).`);
      return response.json();
    }),
  ]);
}

/** Public, read-only requests. No signing credentials cross this boundary. */
export async function readPortfolio(
  accountId: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<Portfolio> {
  const [balances, prices] = await fetchBalancesAndPrices(
    accountId,
    signal,
    request,
  );
  return valuePortfolio(balances.tinybars, balances.tokens, prices);
}

/** Reads both aggregate Vault valuation and per-token holdings in one pass. */
export async function readPortfolioDetails(
  accountId: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<PortfolioDetails> {
  const [balances, prices] = await fetchBalancesAndPrices(
    accountId,
    signal,
    request,
  );
  return {
    portfolio: valuePortfolio(balances.tinybars, balances.tokens, prices),
    holdings: extractTokenHoldings(balances.tokens, prices),
  };
}
