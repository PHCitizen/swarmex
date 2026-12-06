import { dayMs, type MarketObservation, utcDay } from "@swarmex/market-data";

function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function closesByDay(market: MarketObservation | undefined, latest: number) {
  if (!Array.isArray(market?.closes)) return undefined;
  const byDay = new Map<number, number>();
  for (const close of market.closes) {
    if (
      !close ||
      !Number.isSafeInteger(close.at) ||
      close.at < 0 ||
      close.at !== utcDay(close.at) ||
      close.at > latest ||
      !positive(close.priceUsd) ||
      byDay.has(close.at)
    )
      return undefined;
    byDay.set(close.at, close.priceUsd);
  }
  return byDay;
}

function recentCloses(
  prices: Map<number, number> | undefined,
  latest: number,
  count: number,
) {
  const closes: number[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const price = prices?.get(latest - i * dayMs);
    if (price === undefined) return undefined;
    closes.push(price);
  }
  return closes;
}

const finite = (value: number) => (Number.isFinite(value) ? value : null);

function sma(closes: number[] | undefined) {
  if (!closes?.length) return null;
  // Average offsets so flat history stays exactly at its published price.
  const floor = Math.min(...closes);
  const mean =
    floor +
    closes.reduce((sum, price) => sum + (price - floor) / closes.length, 0);
  return positive(mean) ? mean : null;
}

function dailyReturn(
  prices: Map<number, number> | undefined,
  latest: number,
  days: number,
) {
  const closes = recentCloses(prices, latest, days + 1);
  return closes ? finite(closes[days] / closes[0] - 1) : null;
}

const rsiPeriod = 14;

function wilderRsi(closes: number[] | undefined) {
  if (!closes || closes.length <= rsiPeriod) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    const up = Math.max(0, change) / rsiPeriod;
    const down = Math.max(0, -change) / rsiPeriod;
    const weight = i <= rsiPeriod ? 1 : (rsiPeriod - 1) / rsiPeriod;
    gain = weight * gain + up;
    loss = weight * loss + down;
  }
  if (gain === 0 && loss === 0) return 50;
  return finite(100 - 100 / (1 + gain / loss));
}

function meanAbsDailyMove(closes: number[] | undefined) {
  if (!closes) return null;
  let mean = 0;
  for (let i = 1; i < closes.length; i++) {
    mean += Math.abs(closes[i] / closes[i - 1] - 1) / (closes.length - 1);
  }
  return finite(mean);
}

export function calculateCloseIndicators(
  market: MarketObservation | undefined,
  observedAt: string,
) {
  const latest = utcDay(Date.parse(observedAt)) - dayMs;
  const prices = closesByDay(market, latest);
  return {
    returns: {
      return1d: dailyReturn(prices, latest, 1),
      return7d: dailyReturn(prices, latest, 7),
      return30d: dailyReturn(prices, latest, 30),
    },
    trend: {
      sma50Usd: sma(recentCloses(prices, latest, 50)),
      sma200Usd: sma(recentCloses(prices, latest, 200)),
      // Do not reseed Wilder RSI across missing days.
      rsi14: wilderRsi(recentCloses(prices, latest, prices?.size ?? 0)),
      meanAbsDailyMove14: meanAbsDailyMove(recentCloses(prices, latest, 15)),
    },
  };
}
