import { expect, test } from "@playwright/test";
import type { MarketObservation, MarketSnapshot } from "@swarmex/market-data";
import { decideWallet } from "../src/agents/coingecko/decision-report";
import { risingSauceOn } from "./fixtures/coingecko-market";

const day = 86_400_000;
const observedAt = "2026-05-20T12:00:00.000Z";
const today = Date.parse("2026-05-20T00:00:00Z");
const closes = (price: (i: number) => number) =>
  Array.from({ length: 200 }, (_, i) => ({
    at: today - (200 - i) * day,
    priceUsd: price(i),
  }));
const metrics = {
  volume24hUsd: 20_000_000,
  marketCapUsd: 300_000_000,
  fdvUsd: null,
};
const wallet = { tinybars: 250_000_000n, tokens: [] };

function snapshot(): MarketSnapshot {
  return {
    observedAt,
    assets: {
      bitcoin: {
        ...metrics,
        priceUsd: 110,
        closes: closes((i) => (i < 170 ? 100 : 110)),
      },
      "hedera-hashgraph": {
        ...metrics,
        priceUsd: 0.1,
        closes: closes(() => 0.1),
      },
    },
  };
}

test("a held HBAR balance at exact SMA200 equality does not exit even when it trails BTC", () => {
  const hbar = decideWallet(snapshot(), wallet).decisions.find(
    ({ asset }) => asset === "HBAR",
  );
  expect(hbar).toMatchObject({
    candidate: null,
    signal: "NO_SIGNAL",
    indicators: { sma200Usd: 0.1 },
  });
  expect(hbar?.indicators.relativeReturn30).toBeCloseTo(-0.1);
});

test("a held HBAR balance below SMA200 still needs negative relative return", () => {
  const market = snapshot();
  const decision = decideWallet(
    {
      ...market,
      assets: {
        bitcoin: { ...metrics, priceUsd: 110, closes: closes(() => 100) },
        "hedera-hashgraph": {
          ...metrics,
          priceUsd: 0.09,
          closes: closes(() => 0.1),
        },
      },
    },
    wallet,
  ).decisions.find(({ asset }) => asset === "HBAR");
  expect(decision).toMatchObject({
    candidate: null,
    signal: "NO_SIGNAL",
    indicators: { relativeReturn30: 0 },
  });
});

test("a gap in completed daily closes cannot produce an exit signal", () => {
  const market = snapshot();
  const decision = decideWallet(
    {
      ...market,
      assets: {
        ...market.assets,
        "hedera-hashgraph": {
          ...metrics,
          priceUsd: 0.09,
          closes: closes(() => 0.1).filter((_, i) => i !== 190),
        },
      },
    },
    wallet,
  ).decisions.find(({ asset }) => asset === "HBAR");
  expect(decision).toMatchObject({
    candidate: null,
    signal: "NO_SIGNAL",
    indicators: { sma200Usd: null },
  });
});

const risingSauce = risingSauceOn(closes(() => 1));
const benchmark = {
  ...metrics,
  priceUsd: 110,
  closes: closes((i) => (i < 170 ? 100 : 105)),
};

function sauceReport(sauce: MarketObservation = risingSauce, btc = benchmark) {
  return decideWallet(
    { observedAt, assets: { saucerswap: sauce, bitcoin: btc } },
    wallet,
  );
}

test("a qualifying SAUCE entry has worked completed-day evidence but no signal until review", () => {
  const report = sauceReport();
  expect(report.btcTrend).toBe("ABOVE_SMA200");
  const sauce = report.decisions.find(({ asset }) => asset === "SAUCE");
  expect(sauce).toMatchObject({ candidate: "BUY", signal: "NO_SIGNAL" });
  const indicators = sauce?.indicators;
  expect(indicators?.priceUsd).toBe(1.2);
  expect(indicators?.sma50Usd).toBeCloseTo(1.0465, 7);
  expect(indicators?.sma200Usd).toBeCloseTo(1.011625, 7);
  expect(indicators?.rsi14).toBeCloseTo(62.801932367, 7);
  expect(indicators?.relativeReturn30).toBeCloseTo(0.085, 7);
  expect(indicators?.meanAbsDailyMove14).toBeCloseTo(0.014017998, 7);
  expect(indicators?.fdvToMarketCap).toBe(2);
});

test("relative return needs matching completed-day histories", () => {
  const { decisions } = sauceReport(risingSauce, {
    ...benchmark,
    closes: benchmark.closes.map((close) => ({ ...close, at: close.at - day })),
  });
  expect(decisions.find(({ asset }) => asset === "SAUCE")).toMatchObject({
    candidate: null,
    signal: "NO_SIGNAL",
    indicators: { relativeReturn30: null },
  });
});

for (const { name, evidence, reason } of [
  {
    name: "unavailable dilution",
    evidence: { fdvUsd: null },
    reason: /FDV\/market-cap/,
  },
  {
    name: "excessive dilution",
    evidence: { fdvUsd: 600_000_001 },
    reason: /FDV\/market-cap/,
  },
  {
    name: "volume below the floor",
    evidence: { volume24hUsd: 19_999_999 },
    reason: /volume/,
  },
]) {
  test(`an otherwise qualifying entry stays NO_SIGNAL with ${name}`, () => {
    const { decisions } = sauceReport({ ...risingSauce, ...evidence });
    expect(decisions.find(({ asset }) => asset === "SAUCE")).toMatchObject({
      candidate: null,
      signal: "NO_SIGNAL",
      reason: expect.stringMatching(reason),
    });
  });
}
