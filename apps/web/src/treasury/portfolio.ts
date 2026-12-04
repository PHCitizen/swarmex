const mirror = "https://testnet.mirrornode.hedera.com";
const pricesUrl = "https://test-api.saucerswap.finance/tokens";
const usdScale = 100_000_000n;

export type Portfolio = Readonly<{
  usd: number;
  diamonds: bigint;
  goldBars: bigint;
  unpriced: readonly string[];
}>;

type Price = { id: string; decimals: number; priceUsd: number };
type Holding = { token_id: string; balance: number | string };

/** Fixed-point USD arithmetic: floor denominations after adding priced holdings. */
export function valuePortfolio(
  tinybars: number | string,
  tokens: readonly Holding[],
  prices: readonly Price[],
): Portfolio {
  const byId = new Map(prices.map((price) => [price.id, price]));
  let total = 0n;
  const unpriced: string[] = [];
  for (const holding of [{ token_id: "HBAR", balance: tinybars }, ...tokens]) {
    if (
      typeof holding.balance === "number" &&
      !Number.isSafeInteger(holding.balance)
    ) {
      throw new Error("Balance exceeds safe numeric precision.");
    }
    const amount = BigInt(holding.balance);
    if (amount < 0n) throw new Error("Invalid negative balance.");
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
  if (!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(accountId)) {
    throw new Error("Enter a Hedera account ID such as 0.0.42.");
  }
  async function json(url: string) {
    const response = await request(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    });
    if (!response.ok)
      throw new Error(`Balance lookup failed (${response.status}).`);
    return response.json();
  }
  const [account, prices] = await Promise.all([
    json(`${mirror}/api/v1/accounts/${accountId}`),
    json(pricesUrl),
  ]);
  const tokens: Holding[] = [];
  let next: string | null =
    `${mirror}/api/v1/accounts/${accountId}/tokens?limit=100`;
  const visited = new Set<string>();
  while (next) {
    const url = new URL(next, mirror);
    if (
      url.origin !== mirror ||
      url.pathname !== `/api/v1/accounts/${accountId}/tokens` ||
      visited.has(url.href)
    ) {
      throw new Error("Invalid balance pagination.");
    }
    visited.add(url.href);
    const page = await json(url.href);
    tokens.push(...page.tokens);
    next = page.links?.next ?? null;
  }
  return valuePortfolio(account.balance.balance, tokens, prices);
}
