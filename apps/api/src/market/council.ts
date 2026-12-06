import { Check } from "@sinclair/typebox/value";
import {
  type CouncilMarket,
  councilMarketPath,
  councilMarketSchema,
  councilWatchlist,
} from "@swarmex/market-data/council";
import { Elysia } from "elysia";
import { failure } from "../http-response";

/** Fixed public endpoints only: no credentials or user-controlled upstream URLs. */
export function createCouncilMarket({
  request = fetch,
  now = Date.now,
}: {
  request?: typeof fetch;
  now?: () => number;
} = {}) {
  let cached: CouncilMarket | undefined;
  let pending: Promise<CouncilMarket> | undefined;
  async function load(): Promise<CouncilMarket> {
    const ids: Record<string, string> = {
      BTC: "bitcoin",
      ETH: "ethereum",
      HBAR: "hedera-hashgraph",
    };
    let fundamentals: Record<string, unknown>[] = [];
    try {
      const response = await request(
        "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=bitcoin,ethereum,hedera-hashgraph",
        {
          signal: AbortSignal.timeout(10_000),
          redirect: "error",
        },
      );
      if (response.ok) {
        const body = await response.json();
        if (Array.isArray(body)) fundamentals = body;
      } else await response.body?.cancel();
    } catch {
      /* Missing fundamentals are explicit, never inferred by the model. */
    }
    const assets = await Promise.all(
      councilWatchlist.map(async (ticker) => {
        const base = `https://api.exchange.coinbase.com/products/${ticker}-USD`;
        const json = async (url: string) => {
          const response = await request(url, {
            signal: AbortSignal.timeout(15_000),
            redirect: "error",
          });
          if (!response.ok) {
            await response.body?.cancel();
            throw new Error("Public market data unavailable.");
          }
          return response.json();
        };
        const [product, tick, stats, candles] = await Promise.all([
          json(base),
          json(`${base}/ticker`),
          json(`${base}/stats`),
          json(`${base}/candles?granularity=3600`),
        ]);
        const observedAt = Date.parse(tick.time);
        if (
          !Array.isArray(candles) ||
          product.status !== "online" ||
          product.trading_disabled ||
          !Number.isFinite(observedAt) ||
          observedAt > now() ||
          now() - observedAt > 60_000
        )
          throw new Error("Invalid or stale public market data.");
        const fundamental = fundamentals.find(
          (item) => item.id === ids[ticker],
        );
        const updated = Date.parse(String(fundamental?.last_updated ?? ""));
        const hasFundamentals =
          fundamental &&
          Number.isFinite(updated) &&
          updated <= now() &&
          now() - updated <= 3_600_000 &&
          typeof fundamental.market_cap === "number" &&
          fundamental.market_cap > 0 &&
          typeof fundamental.circulating_supply === "number" &&
          fundamental.circulating_supply >= 0;
        return {
          ticker,
          bid: Number(tick.bid),
          ask: Number(tick.ask),
          observedAt,
          quantityStep: Number(product.base_increment),
          volume24h: Number(stats.volume),
          open24h: Number(stats.open),
          price: Number(tick.price),
          // Exclude the current unfinished hourly candle.
          closes: candles
            .filter(
              (row) => Array.isArray(row) && row[0] * 1000 + 3_600_000 <= now(),
            )
            .map((row) => ({
              at: Number(row[0]) * 1000,
              price: Number(row[4]),
            }))
            .sort((a, b) => a.at - b.at),
          fundamentals: hasFundamentals
            ? {
                marketCapUsd: fundamental.market_cap as number,
                circulatingSupply: fundamental.circulating_supply as number,
                totalSupply:
                  typeof fundamental.total_supply === "number" &&
                  fundamental.total_supply >= 0
                    ? fundamental.total_supply
                    : null,
                observedAt: updated,
                source: "coingecko" as const,
              }
            : null,
        };
      }),
    );
    const snapshot = { observedAt: now(), assets };
    if (
      !Check(councilMarketSchema, snapshot) ||
      assets.some((asset) => asset.ask < asset.bid || asset.closes.length < 24)
    )
      throw new Error("Invalid public market snapshot.");
    cached = snapshot;
    return snapshot;
  }
  return new Elysia().get(councilMarketPath, async ({ set }) => {
    set.headers["cache-control"] = "no-store";
    try {
      if (
        cached &&
        now() - cached.observedAt < 15_000 &&
        cached.assets.every((asset) => now() - asset.observedAt <= 60_000)
      )
        return cached;
      pending ??= load().finally(() => {
        pending = undefined;
      });
      return await pending;
    } catch {
      return failure(
        503,
        "Council market data unavailable; new orders are blocked.",
      );
    }
  });
}
