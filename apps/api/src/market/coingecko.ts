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
import { readSnapshotFile, writeSnapshotFile } from "./snapshot-file";

const coinIds = [benchmarkMarketId, ...walletMarketIds];
const freshForMs = 15 * 60_000;
const unavailable = "CoinGecko market data is unavailable.";

export type CoinGeckoOptions = Readonly<{
  apiKey?: string;
  cachePath?: string;
  now?: () => number;
  fetch?: typeof fetch;
  logger?: Pick<Console, "log" | "warn">;
}>;

// Only messages we construct ourselves are safe to include in logs.
class CoinGeckoRefreshError extends Error {}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new CoinGeckoRefreshError("Invalid market response.");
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
    throw new CoinGeckoRefreshError("Invalid market value.");
  }
  return value;
}

function dailyCloses(chart: unknown, observedAt: number): DailyClose[] {
  const { prices } = record(chart);
  if (!Array.isArray(prices))
    throw new CoinGeckoRefreshError("Invalid price history.");
  const closes = new Map<number, DailyClose>();
  for (const point of prices) {
    if (!Array.isArray(point) || point.length !== 2)
      throw new CoinGeckoRefreshError("Invalid price point.");
    const [at, price] = point;
    if (!Number.isSafeInteger(at) || at < 0 || at > observedAt)
      throw new CoinGeckoRefreshError("Invalid price timestamp.");
    // Daily series points are UTC midnight; ignore today's and intraday/live observations.
    if (at >= utcDay(observedAt) || at !== utcDay(at)) continue;
    const priceUsd = metric(price, true);
    if (priceUsd === null || closes.has(at))
      throw new CoinGeckoRefreshError("Invalid daily close.");
    closes.set(at, { at, priceUsd });
  }
  return [...closes.values()].sort((a, b) => a.at - b.at);
}

export function createCoinGeckoMarket({
  apiKey,
  cachePath,
  now = Date.now,
  fetch: request = fetch,
  logger = console,
}: CoinGeckoOptions = {}) {
  const key = apiKey?.trim();
  if (key) {
    logger.log(
      "[CoinGecko] Demo API key loaded; waiting for a snapshot request.",
    );
  } else {
    logger.warn(
      "[CoinGecko] COINGECKO_API_KEY is missing; market data disabled.",
    );
  }
  let cached: { at: number; snapshot: MarketSnapshot } | undefined;
  let refreshing: Promise<MarketSnapshot> | undefined;
  let shouldLoadCache = Boolean(cachePath);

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
    if (!response.ok) {
      throw new CoinGeckoRefreshError(
        `Upstream returned HTTP ${response.status}.`,
      );
    }
    return response.json();
  }

  async function refresh(): Promise<MarketSnapshot> {
    logger.log("[CoinGecko] Refreshing market snapshot.");
    const at = now();
    const markets = await fetchCoinGeckoJson("/coins/markets", {
      ids: coinIds.join(","),
    });
    if (!Array.isArray(markets)) {
      throw new CoinGeckoRefreshError("Invalid markets response.");
    }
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
      throw new CoinGeckoRefreshError("Refresh crossed a UTC day boundary.");
    const observations = results.flatMap((result) => {
      if (result.status === "rejected") throw result.reason;
      return result.value ? [result.value] : [];
    });
    if (!observations.length) {
      throw new CoinGeckoRefreshError("No supported markets returned.");
    }
    const snapshot: MarketSnapshot = {
      observedAt: new Date(at).toISOString(),
      assets: Object.fromEntries(observations),
    };
    if (cachePath) {
      try {
        await writeSnapshotFile(cachePath, snapshot);
      } catch {
        logger.warn(
          "[CoinGecko] Could not save snapshot cache; using memory only.",
        );
      }
    }
    cached = { at, snapshot };
    logger.log(
      `[CoinGecko] Snapshot refreshed (${observations.length} assets).`,
    );
    return snapshot;
  }

  async function loadOrRefresh() {
    if (shouldLoadCache && cachePath) {
      shouldLoadCache = false;
      try {
        const saved = await readSnapshotFile(cachePath, coinIds);
        if (saved && saved.at <= now()) cached = saved;
      } catch {
        logger.warn(
          "[CoinGecko] Could not load snapshot cache; fetching fresh data.",
        );
      }
    }
    if (cached && now() - cached.at < freshForMs) return cached.snapshot;
    return refresh();
  }

  async function snapshot() {
    if (cached && now() - cached.at < freshForMs) return cached.snapshot;
    refreshing ??= loadOrRefresh()
      .catch((error) => {
        const reason =
          error instanceof CoinGeckoRefreshError
            ? error.message
            : "Request failed or response could not be read.";
        // The last success can expire while callers wait for this refresh.
        if (cached && now() - cached.at <= marketSnapshotMaxAgeMs) {
          logger.warn(
            `[CoinGecko] Refresh failed: ${reason} Serving stale snapshot.`,
          );
          return { ...cached.snapshot, stale: true as const };
        }
        logger.warn(
          `[CoinGecko] Refresh failed: ${reason} No usable snapshot.`,
        );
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
      if (!key) return failure(503, unavailable);
      try {
        return Response.json(await snapshot(), { headers: securityHeaders });
      } catch {
        return failure(503, unavailable);
      }
    },
  );
}
