import {
  dayMs,
  type MarketObservation,
  type MarketSnapshot,
  utcDay,
} from "@swarmex/market-data";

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

function sma200(prices: Map<number, number> | undefined, latest: number) {
  let mean = 0;
  for (let i = 0; i < 200; i++) {
    const price = prices?.get(latest - i * dayMs);
    if (price === undefined) return null;
    mean += price / 200;
  }
  return positive(mean) ? mean : null;
}

function return30(prices: Map<number, number> | undefined, latest: number) {
  for (let i = 0; i <= 30; i++) {
    if (!prices?.has(latest - i * dayMs)) return null;
  }
  const start = prices?.get(latest - 30 * dayMs);
  const end = prices?.get(latest);
  if (start === undefined || end === undefined) return null;
  return end / start - 1;
}

function hbarQuantity(tinybars: bigint) {
  const padded = tinybars.toString().padStart(9, "0");
  const fraction = padded.slice(-8).replace(/0+$/, "");
  return fraction ? `${padded.slice(0, -8)}.${fraction}` : padded.slice(0, -8);
}

export function decideHbar(snapshot: MarketSnapshot, tinybars: bigint) {
  const latest = utcDay(Date.parse(snapshot.observedAt)) - dayMs;
  const btc = snapshot.assets?.bitcoin;
  const hbar = snapshot.assets?.["hedera-hashgraph"];
  const btcCloses = closesByDay(btc, latest);
  const hbarCloses = closesByDay(hbar, latest);
  const btcSma200 = sma200(btcCloses, latest);
  const hbarSma200 = sma200(hbarCloses, latest);
  const btcReturn = return30(btcCloses, latest);
  const hbarReturn = return30(hbarCloses, latest);
  const relative =
    btcReturn === null || hbarReturn === null ? null : hbarReturn - btcReturn;
  const relativeReturn30 =
    relative !== null && Number.isFinite(relative) ? relative : null;
  const priceUsd = positive(hbar?.priceUsd) ? hbar.priceUsd : null;
  const btcPriceUsd = positive(btc?.priceUsd) ? btc.priceUsd : null;
  const sufficient =
    priceUsd !== null && hbarSma200 !== null && relativeReturn30 !== null;
  const sell =
    tinybars > 0n &&
    sufficient &&
    priceUsd < hbarSma200 &&
    relativeReturn30 < 0;
  return {
    observedAt: snapshot.observedAt,
    priceSource: "CoinGecko USD market reference, not a testnet quote",
    btcTrend:
      btcSma200 === null || btcPriceUsd === null
        ? "UNAVAILABLE"
        : btcPriceUsd > btcSma200
          ? "ABOVE_SMA200"
          : "AT_OR_BELOW_SMA200",
    decisions: [
      {
        asset: "HBAR",
        quantity: hbarQuantity(tinybars),
        signal: sell ? ("SELL" as const) : ("NO_SIGNAL" as const),
        reason: sell
          ? "Held HBAR is below its SMA200 and underperformed BTC over 30 completed days."
          : !sufficient
            ? "Insufficient or invalid HBAR price, SMA200 history, or matching BTC/HBAR return data."
            : tinybars === 0n
              ? "No native HBAR is held; this review evaluates exits only."
              : "Held HBAR does not meet both exit conditions (below SMA200 and negative relative return).",
        indicators: { priceUsd, sma200Usd: hbarSma200, relativeReturn30 },
      },
    ],
    limitations:
      "Native HBAR only. Entry-price and open-order checks are omitted. No AI risk review, entries, or trade amounts.",
  };
}

export type DecisionReport = ReturnType<typeof decideHbar>;

const usd = (value: number | null) =>
  value === null ? "unavailable" : `$${Number(value.toPrecision(5))}`;

export function formatDecisionReport(
  report: DecisionReport & Pick<MarketSnapshot, "stale">,
): string {
  const evidence = report.decisions.map(
    ({ asset, quantity, signal, reason, indicators }) => {
      const { priceUsd, sma200Usd, relativeReturn30 } = indicators;
      const relative =
        relativeReturn30 === null
          ? "unavailable"
          : `${(relativeReturn30 * 100).toFixed(2)}%`;
      return `${asset}: ${signal} (${quantity} HBAR held). ${reason} Price: ${usd(priceUsd)}; SMA200: ${usd(sma200Usd)}; 30-day return vs BTC: ${relative}.`;
    },
  );
  const observation = report.stale
    ? `Stale CoinGecko market data (observed ${report.observedAt}). ${report.priceSource}.`
    : `Observed ${report.observedAt} (${report.priceSource}).`;
  return [...evidence, observation, report.limitations].join("\n");
}
