import {
  benchmarkMarketId,
  type DailyClose,
  type MarketSnapshot,
  marketSnapshotMaxAgeMs,
  marketSnapshotPath,
  utcDay,
  walletMarketIds,
} from "@swarmex/market-data";
import { Elysia } from "elysia";
import { failure, securityHeaders } from "../http-response";

const coinIds = [benchmarkMarketId, ...walletMarketIds];
const freshForMs = 15 * 60_000;
const unavailable = "CoinGecko market data is unavailable.";

export type CoinGeckoOptions = Readonly<{
  apiKey?: string;
  now?: () => number;
  fetch?: typeof fetch;
}>;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid CoinGecko response.");
  }
  return value as Record<string, unknown>;
}

function metric(value: unknown, positive = false): number | null {
  if (value == null) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    (positive && value === 0)
  ) {
    throw new Error("Invalid CoinGecko market value.");
  }
  return value;
}

function dailyCloses(chart: unknown, observedAt: number): DailyClose[] {
  const { prices } = record(chart);
  if (!Array.isArray(prices))
    throw new Error("Invalid CoinGecko price history.");
  const closes = new Map<number, DailyClose>();
  for (const point of prices) {
    if (!Array.isArray(point) || point.length !== 2)
      throw new Error("Invalid CoinGecko price point.");
    const [at, price] = point;
    if (!Number.isSafeInteger(at) || at < 0 || at > observedAt)
      throw new Error("Invalid CoinGecko price timestamp.");
    // Daily series points are UTC midnight; ignore today's and intraday/live observations.
    if (at >= utcDay(observedAt) || at !== utcDay(at)) continue;
    const priceUsd = metric(price, true);
    if (priceUsd === null || closes.has(at))
      throw new Error("Invalid CoinGecko daily close.");
    closes.set(at, { at, priceUsd });
  }
  return [...closes.values()].sort((a, b) => a.at - b.at);
}

export function createCoinGeckoMarket({
  apiKey,
  now = Date.now,
  fetch: request = fetch,
}: CoinGeckoOptions = {}) {
  const key = apiKey?.trim();
  let cached: { at: number; snapshot: MarketSnapshot } | undefined;
  let refreshing: Promise<MarketSnapshot> | undefined;

  async function fetchCoinGeckoJson(
    path: string,
    params: Record<string, string>,
    { allowMissing = false } = {},
  ): Promise<unknown> {
    if (!key) throw new Error(unavailable);
    const response = await request(
      `https://api.coingecko.com/api/v3${path}?${new URLSearchParams({ vs_currency: "usd", ...params })}`,
      {
        headers: { "x-cg-demo-api-key": key },
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (allowMissing && response.status === 404) return undefined;
    if (!response.ok) throw new Error(unavailable);
    return response.json();
  }

  async function refresh(): Promise<MarketSnapshot> {
    const at = now();
    const markets = await fetchCoinGeckoJson("/coins/markets", {
      ids: coinIds.join(","),
    });
    if (!Array.isArray(markets)) throw new Error("Invalid CoinGecko markets.");
    const byId = new Map(markets.map(record).map((row) => [row.id, row]));
    const results = await Promise.allSettled(
      coinIds.map(async (id) => {
        const market = byId.get(id);
        if (!market) return undefined;
        const chart = await fetchCoinGeckoJson(
          `/coins/${id}/market_chart`,
          { days: "365", interval: "daily" },
          { allowMissing: true },
        );
        return [
          id,
          {
            priceUsd: metric(market.current_price, true),
            volume24hUsd: metric(market.total_volume),
            marketCapUsd: metric(market.market_cap),
            fdvUsd: metric(market.fully_diluted_valuation),
            closes: chart === undefined ? [] : dailyCloses(chart, now()),
          },
        ] as const;
      }),
    );
    if (utcDay(at) !== utcDay(now()))
      throw new Error("Market refresh crossed a UTC day boundary.");
    const observations = results.flatMap((result) => {
      if (result.status === "rejected") throw result.reason;
      return result.value ? [result.value] : [];
    });
    if (!observations.length) throw new Error(unavailable);
    const snapshot: MarketSnapshot = {
      observedAt: new Date(at).toISOString(),
      assets: Object.fromEntries(observations),
    };
    cached = { at, snapshot };
    return snapshot;
  }

  async function snapshot() {
    if (cached && now() - cached.at < freshForMs) return cached.snapshot;
    refreshing ??= refresh()
      .catch((error) => {
        // The last success can expire while callers wait for this refresh.
        if (cached && now() - cached.at <= marketSnapshotMaxAgeMs) {
          return { ...cached.snapshot, stale: true as const };
        }
        throw error;
      })
      .finally(() => {
        refreshing = undefined;
      });
    return refreshing;
  }

  return new Elysia({ name: "coingecko-market" }).get(
    marketSnapshotPath,
    async ({ request }) => {
      if (new URL(request.url).search)
        return failure(400, "The market snapshot takes no inputs.");
      try {
        return Response.json(await snapshot(), { headers: securityHeaders });
      } catch {
        return failure(503, unavailable);
      }
    },
  );
}
