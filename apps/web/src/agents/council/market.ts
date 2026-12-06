import { Check } from "@sinclair/typebox/value";
import {
  type CouncilMarket,
  councilMarketPath,
  councilMarketSchema,
} from "@swarmex/market-data/council";

/** Do not turn the display-only spot-price fallback into executable quotes. */
export async function readCouncilMarket(
  signal?: AbortSignal,
  request: typeof fetch = fetch,
  clock: () => number = Date.now,
): Promise<CouncilMarket> {
  const response = await request(councilMarketPath, {
    signal: AbortSignal.any([
      ...(signal ? [signal] : []),
      AbortSignal.timeout(20_000),
    ]),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Council market data is unavailable.");
  const body: unknown = await response.json();
  const now = clock();
  if (
    !Check(councilMarketSchema, body) ||
    body.observedAt > now ||
    now - body.observedAt > 60_000 ||
    body.assets.some(
      (asset) =>
        asset.observedAt > now ||
        now - asset.observedAt > 60_000 ||
        asset.ask < asset.bid ||
        asset.closes.some((point) => point.at > now),
    )
  )
    throw new Error("Council market data is invalid or stale.");
  return body;
}
