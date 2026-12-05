export const marketSnapshotPath = "/api/coingecko/snapshot";
export const dayMs = 86_400_000;
export const utcDay = (time: number) => Math.floor(time / dayMs) * dayMs;

export type DailyClose = Readonly<{ at: number; priceUsd: number }>;
export type MarketObservation = Readonly<{
  priceUsd: number | null;
  volume24hUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  closes: readonly DailyClose[];
}>;
export type MarketSnapshot = Readonly<{
  observedAt: string;
  assets: Readonly<Partial<Record<string, MarketObservation>>>;
}>;
