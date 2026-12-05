import { balanceUnits, readTestnetBalances } from "../wallet/testnet-balances";

const pricesUrl = "https://test-api.saucerswap.finance/tokens";
const usdScale = 100_000_000n;

export type Portfolio = Readonly<{
  usd: number;
  diamonds: bigint;
  goldBars: bigint;
  unpriced: readonly string[];
}>;

type Price = { id: string; decimals: number; priceUsd: number };
type Holding = { token_id: string; balance: bigint | number | string };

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
    if (
      !price ||
      !Number.isInteger(price.decimals) ||
      price.decimals < 0 ||
      price.decimals > 18 ||
      !Number.isFinite(price.priceUsd) ||
      price.priceUsd <= 0
    ) {
      unpriced.push(holding.token_id);
      continue;
    }
    const scaledPrice = Math.round(price.priceUsd * Number(usdScale));
    if (!Number.isSafeInteger(scaledPrice) || scaledPrice <= 0) {
      unpriced.push(holding.token_id);
      continue;
    }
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

/** Public, read-only requests. No signing credentials cross this boundary. */
export async function readPortfolio(
  accountId: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<Portfolio> {
  const [balances, prices] = await Promise.all([
    readTestnetBalances(accountId, signal, request),
    request(pricesUrl, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    }).then((response) => {
      if (!response.ok)
        throw new Error(`Balance lookup failed (${response.status}).`);
      return response.json();
    }),
  ]);
  return valuePortfolio(balances.tinybars, balances.tokens, prices);
}
