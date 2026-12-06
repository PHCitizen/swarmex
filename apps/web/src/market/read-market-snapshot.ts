import { type MarketSnapshot, marketSnapshotPath } from "@swarmex/market-data";

export async function readMarketSnapshot(
  signal: AbortSignal,
): Promise<MarketSnapshot> {
  const response = await fetch(marketSnapshotPath, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(35_000)]),
  });
  if (!response.ok) throw new Error("CoinGecko market data is unavailable.");
  return response.json();
}
