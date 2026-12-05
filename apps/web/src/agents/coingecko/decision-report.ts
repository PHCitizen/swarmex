import {
  benchmarkMarketId,
  dayMs,
  type MarketObservation,
  type MarketSnapshot,
  utcDay,
  walletMarketIds,
} from "@swarmex/market-data";
import { createSaucerSwap } from "@swarmex/saucerswap";
import type { TestnetBalances } from "../../wallet/testnet-balances";

const { supportedAssets } = createSaucerSwap({ network: "testnet" });

// Native HBAR uses WHBAR's ID only for swap routing, not for balance lookup.
const walletMarkets: Record<
  (typeof walletMarketIds)[number],
  {
    asset: string;
    holdings: typeof supportedAssets;
  }
> = {
  "hedera-hashgraph": {
    asset: "HBAR",
    holdings: supportedAssets.filter(
      ({ native, id }) => native || id === "0.0.15058",
    ),
  },
  saucerswap: {
    asset: "SAUCE",
    holdings: supportedAssets.filter(
      ({ native, id }) => !native && id === "0.0.1183558",
    ),
  },
};
const reviewedMarkets = walletMarketIds.map((id) => ({
  id,
  ...walletMarkets[id],
}));
const testnetUsdc = supportedAssets.find(
  ({ native, id }) => !native && id === "0.0.5449",
);
const reviewedTokenIds = new Set<string>(
  reviewedMarkets.flatMap(({ holdings }) =>
    holdings.filter(({ native }) => !native).map(({ id }) => id),
  ),
);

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

function return30(prices: Map<number, number> | undefined, latest: number) {
  const closes = recentCloses(prices, latest, 31);
  return closes ? finite(closes[30] / closes[0] - 1) : null;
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

function quantity(units: bigint, decimals: number) {
  const padded = units.toString().padStart(decimals + 1, "0");
  const split = padded.length - decimals;
  const fraction = padded.slice(split).replace(/0+$/, "");
  return fraction
    ? `${padded.slice(0, split)}.${fraction}`
    : padded.slice(0, split);
}

function calculateIndicators(
  market: MarketObservation | undefined,
  btcReturn: number | null,
  latest: number,
) {
  const prices = closesByDay(market, latest);
  const assetReturn = return30(prices, latest);
  return {
    priceUsd: positive(market?.priceUsd) ? market.priceUsd : null,
    sma50Usd: sma(recentCloses(prices, latest, 50)),
    sma200Usd: sma(recentCloses(prices, latest, 200)),
    // Do not reseed RSI across missing days: Wilder smoothing uses the full series.
    rsi14: wilderRsi(recentCloses(prices, latest, prices?.size ?? 0)),
    relativeReturn30:
      btcReturn === null || assetReturn === null
        ? null
        : finite(assetReturn - btcReturn),
    meanAbsDailyMove14: meanAbsDailyMove(recentCloses(prices, latest, 15)),
    volume24hUsd:
      market?.volume24hUsd === 0 || positive(market?.volume24hUsd)
        ? market.volume24hUsd
        : null,
    fdvToMarketCap:
      positive(market?.marketCapUsd) && positive(market?.fdvUsd)
        ? finite(market.fdvUsd / market.marketCapUsd)
        : null,
  };
}

type MarketIndicators = ReturnType<typeof calculateIndicators>;

function buyBlocker(
  {
    priceUsd,
    sma50Usd,
    sma200Usd,
    relativeReturn30,
    rsi14,
    volume24hUsd,
    fdvToMarketCap,
  }: MarketIndicators,
  btcAboveSma200: boolean | null,
  held: boolean,
) {
  if (
    priceUsd === null ||
    sma50Usd === null ||
    sma200Usd === null ||
    relativeReturn30 === null ||
    rsi14 === null ||
    btcAboveSma200 === null ||
    volume24hUsd === null
  )
    return "Insufficient or invalid trend, RSI, BTC benchmark, or volume data.";
  if (priceUsd <= sma50Usd || sma50Usd <= sma200Usd || relativeReturn30 <= 0)
    return "Price, moving averages, or relative return do not meet the uptrend rule.";
  if (rsi14 < 40 || rsi14 > 65) return "RSI is outside 40–65.";
  if (!btcAboveSma200) return "BTC is not above its SMA200.";
  if (volume24hUsd < 20_000_000)
    return "24-hour USD volume is below $20 million.";
  if (!held && (fdvToMarketCap === null || fdvToMarketCap > 2))
    return "A new entry needs a valid FDV/market-cap ratio of at most 2.";
  return null;
}

export function decideWallet(
  snapshot: MarketSnapshot,
  wallet: TestnetBalances,
) {
  const latest = utcDay(Date.parse(snapshot.observedAt)) - dayMs;
  const btc = snapshot.assets?.[benchmarkMarketId];
  const btcCloses = closesByDay(btc, latest);
  const btcSma200 = sma(recentCloses(btcCloses, latest, 200));
  const btcReturn = return30(btcCloses, latest);
  const btcPriceUsd = positive(btc?.priceUsd) ? btc.priceUsd : null;
  const btcAboveSma200 =
    btcSma200 === null || btcPriceUsd === null ? null : btcPriceUsd > btcSma200;
  const tokens = new Map(
    wallet.tokens.map(({ token_id, balance }) => [token_id, balance]),
  );
  const decisions = reviewedMarkets.map(({ id, asset, holdings }) => {
    const market = snapshot.assets?.[id];
    const indicators = calculateIndicators(market, btcReturn, latest);
    const { priceUsd, sma200Usd, relativeReturn30 } = indicators;
    const balances = holdings.map(({ symbol, native, id, decimals }) => ({
      asset: symbol,
      quantity: quantity(
        native ? wallet.tinybars : (tokens.get(id) ?? 0n),
        decimals,
      ),
    }));
    const held = balances.some(({ quantity }) => quantity !== "0");
    const sufficient =
      priceUsd !== null && sma200Usd !== null && relativeReturn30 !== null;
    const sell =
      held && sufficient && priceUsd < sma200Usd && relativeReturn30 < 0;
    const entryBlocker = buyBlocker(indicators, btcAboveSma200, held);
    const buy = entryBlocker === null;
    return {
      id,
      asset,
      balances,
      candidate: sell ? ("SELL" as const) : buy ? ("BUY" as const) : null,
      signal: sell ? ("SELL" as const) : ("NO_SIGNAL" as const),
      reason: sell
        ? `Held ${asset} is below its SMA200 and underperformed BTC over 30 completed days.`
        : !market
          ? `No CoinGecko market coverage for ${asset}.`
          : !sufficient
            ? `Insufficient or invalid ${asset} price, SMA200 history, or matching BTC return data.`
            : buy
              ? "Trend, relative return, RSI, BTC trend and volume pass the BUY rules; new entries also pass the dilution check."
              : held
                ? `Held ${asset} does not meet both exit conditions (below SMA200 and negative relative return). No BUY setup: ${entryBlocker}`
                : `No entry setup: ${entryBlocker}`,
      indicators,
    };
  });
  const exclusions = wallet.tokens.flatMap(({ token_id, balance }) => {
    if (balance === 0n || reviewedTokenIds.has(token_id)) return [];
    return testnetUsdc?.id === token_id
      ? [
          {
            asset: "testnet USDC",
            quantity: quantity(balance, testnetUsdc.decimals),
            reason: "Testnet token only, not fiat buying power.",
          },
        ]
      : [
          {
            asset: token_id,
            quantity: `${balance} smallest units`,
            reason: "Unsupported testnet token ID.",
          },
        ];
  });
  return {
    observedAt: snapshot.observedAt,
    priceSource: "CoinGecko USD market reference, not a testnet quote",
    btcTrend:
      btcAboveSma200 === null
        ? "UNAVAILABLE"
        : btcAboveSma200
          ? "ABOVE_SMA200"
          : "AT_OR_BELOW_SMA200",
    decisions,
    exclusions,
    limitations:
      "Entry-price and open-order checks are omitted. No trade sizing or stops.",
  };
}

export type DecisionReport = ReturnType<typeof decideWallet>;

const usd = (value: number | null) =>
  value === null ? "unavailable" : `$${Number(value.toPrecision(5))}`;
const percent = (value: number | null) =>
  value === null ? "unavailable" : `${(value * 100).toFixed(2)}%`;
const decimal = (value: number | null) =>
  value === null ? "unavailable" : value.toFixed(2);

export function formatDecisionReport(
  report: Omit<DecisionReport, "decisions"> &
    Pick<MarketSnapshot, "stale"> & {
      decisions: (Omit<DecisionReport["decisions"][number], "signal"> & {
        signal: "BUY" | "SELL" | "NO_SIGNAL";
        verdict?: "APPROVE" | "VETO";
      })[];
    },
): string {
  const evidence = report.decisions.map(
    ({ asset, balances, candidate, signal, reason, indicators, verdict }) => {
      const {
        priceUsd,
        sma50Usd,
        sma200Usd,
        rsi14,
        relativeReturn30,
        meanAbsDailyMove14,
        volume24hUsd,
        fdvToMarketCap,
      } = indicators;
      const held = balances.filter(({ quantity }) => quantity !== "0");
      const quantities = held
        .map(({ asset, quantity }) => `${quantity} ${asset}`)
        .join(" + ");
      const outcome =
        candidate === "BUY" && !verdict
          ? `${signal} — unreviewed BUY candidate`
          : signal;
      return `${asset}: ${outcome} (${quantities || `0 ${asset}`} held). ${reason} Price: ${usd(priceUsd)}; SMA50: ${usd(sma50Usd)}; SMA200: ${usd(sma200Usd)}; RSI(14): ${decimal(rsi14)}; 30-day return vs BTC: ${percent(relativeReturn30)}; mean absolute daily move (14): ${percent(meanAbsDailyMove14)}; 24h volume: ${usd(volume24hUsd)}; FDV/market cap: ${decimal(fdvToMarketCap)}.`;
    },
  );
  const observation = report.stale
    ? `Stale CoinGecko market data (observed ${report.observedAt}). ${report.priceSource}.`
    : `Observed ${report.observedAt} (${report.priceSource}).`;
  return [
    ...evidence,
    `BTC benchmark: ${report.btcTrend === "ABOVE_SMA200" ? "above SMA200" : report.btcTrend === "AT_OR_BELOW_SMA200" ? "at or below SMA200" : "trend unavailable"}.`,
    ...report.exclusions.map(({ asset, quantity, reason }) =>
      asset === "testnet USDC"
        ? `${quantity} ${asset}: ${reason}`
        : `${asset}: ${quantity}. ${reason}`,
    ),
    observation,
    report.limitations,
  ].join("\n");
}
