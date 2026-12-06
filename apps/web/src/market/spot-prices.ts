export const topCoins = ["BTC", "ETH", "HBAR"] as const;
export type TopCoinSymbol = (typeof topCoins)[number];

export type SpotPrices = Readonly<Partial<Record<TopCoinSymbol, number>>>;

export type SpotPricesView = Readonly<{
  status: "loading" | "ready" | "error";
  prices: SpotPrices;
  error?: string;
}>;

const coinGeckoIds: Record<TopCoinSymbol, string> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  HBAR: "hedera-hashgraph",
};

const coinGeckoSimpleUrl = `https://api.coingecko.com/api/v3/simple/price?ids=${Object.values(
  coinGeckoIds,
).join(",")}&vs_currencies=usd`;

const coinbaseSpotUrl = (symbol: TopCoinSymbol) =>
  `https://api.coinbase.com/v2/prices/${symbol}-USD/spot`;

function validPrice(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

async function fetchJson(
  url: string,
  signal: AbortSignal,
  request: typeof fetch,
): Promise<unknown> {
  const response = await request(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(`Price lookup failed (${response.status}).`);
  }
  return response.json();
}

async function readFromCoinGecko(
  signal: AbortSignal,
  request: typeof fetch,
): Promise<SpotPrices> {
  const payload = (await fetchJson(coinGeckoSimpleUrl, signal, request)) as
    | Record<string, { usd?: unknown } | undefined>
    | undefined;
  const prices: Record<string, number> = {};
  for (const symbol of topCoins) {
    const usd = validPrice(payload?.[coinGeckoIds[symbol]]?.usd);
    if (usd !== undefined) prices[symbol] = usd;
  }
  return prices;
}

async function readSymbolFromCoinbase(
  symbol: TopCoinSymbol,
  signal: AbortSignal,
  request: typeof fetch,
): Promise<number | undefined> {
  const payload = (await fetchJson(coinbaseSpotUrl(symbol), signal, request)) as
    | { data?: { amount?: unknown } }
    | undefined;
  return validPrice(payload?.data?.amount);
}

/**
 * Fetches public USD spot prices for BTC, ETH, and HBAR using CoinGecko first
 * and falling back to Coinbase spot quotes for any missing coin.
 */
export async function readSpotPrices(
  signal: AbortSignal,
  request: typeof fetch = fetch,
  onCoinGeckoRequest?: () => void,
): Promise<SpotPrices> {
  const prices: Partial<Record<TopCoinSymbol, number>> = {};
  try {
    signal.throwIfAborted();
    onCoinGeckoRequest?.();
    Object.assign(prices, await readFromCoinGecko(signal, request));
  } catch (error) {
    if (signal.aborted) throw error;
  }

  const missing = topCoins.filter((symbol) => prices[symbol] === undefined);
  if (missing.length > 0) {
    const fallbackResults = await Promise.allSettled(
      missing.map(async (symbol) => {
        const price = await readSymbolFromCoinbase(symbol, signal, request);
        return [symbol, price] as const;
      }),
    );
    for (const result of fallbackResults) {
      if (result.status !== "fulfilled") continue;
      const [symbol, price] = result.value;
      if (price !== undefined) prices[symbol] = price;
    }
  }

  if (topCoins.every((symbol) => prices[symbol] === undefined)) {
    throw new Error("Fiat prices unavailable.");
  }
  return prices;
}

/** Formats a positive USD fiat price across large and micro-cap ranges. */
export function formatUsdPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return "$0";
  if (price >= 1) {
    return `$${price.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (price >= 0.01) {
    return `$${price.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    })}`;
  }
  return `$${price.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })}`;
}

export class SpotPricesSession {
  #view: SpotPricesView = { status: "loading", prices: {} };
  #listeners = new Set<() => void>();
  #pending?: AbortController;

  constructor(private readonly read = readSpotPrices) {}

  current = () => this.#view;
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #publish(view: SpotPricesView) {
    this.#view = view;
    for (const listener of this.#listeners) listener();
  }

  async load() {
    this.#pending?.abort();
    const pending = new AbortController();
    this.#pending = pending;
    if (Object.keys(this.#view.prices).length === 0) {
      this.#publish({ status: "loading", prices: {} });
    }
    try {
      const prices = await this.read(pending.signal);
      if (!pending.signal.aborted) {
        this.#publish({ status: "ready", prices });
      }
    } catch (error) {
      if (!pending.signal.aborted) {
        this.#publish({
          status: "error",
          prices: {},
          error:
            error instanceof Error ? error.message : "Fiat prices unavailable.",
        });
      }
    }
  }

  cancel() {
    this.#pending?.abort();
  }
}
