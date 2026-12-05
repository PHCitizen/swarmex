import type { DailyClose } from "@swarmex/market-data";

export function risingSauceOn(days: readonly DailyClose[]) {
  return {
    // 170 closes at $1, then 15 pairs of +$0.020 and -$0.011.
    closes: days.map(({ at }, i) => ({
      at,
      priceUsd:
        i < 170
          ? 1
          : 1 + (Math.floor((i - 170) / 2) * 9 + (i % 2 === 0 ? 20 : 9)) / 1000,
    })),
    priceUsd: 1.2,
    volume24hUsd: 20_000_000,
    marketCapUsd: 300_000_000,
    fdvUsd: 600_000_000,
  };
}
