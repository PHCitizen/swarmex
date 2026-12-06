import { expect, test } from "@playwright/test";
import { Check } from "@sinclair/typebox/value";
import { eventValidation } from "@swarmex/events";
import { createCoinGeckoReview } from "../src/agents/coingecko/review";
import { AppEvent } from "../src/app-event";
import { swapStation } from "../src/game/building/building";
import { MarketDelivery } from "../src/game/market/market-delivery";
import { marketDeliveryPoint } from "../src/game/market/market-route";
import { coinGeckoSlot } from "../src/game/news/city-layout";
import { NewsCity } from "../src/game/news/news-city";
import { readSpotPrices } from "../src/market/spot-prices";

const requested = {
  type: "market:requested",
  provider: "coingecko",
} as const;

test("CoinGecko sits beside SaucerSwap without overlapping the station", () => {
  const { area, slot } = new MarketDelivery().outlet;
  expect(slot.side).toBe("south");
  expect(area.x).toBeGreaterThan(swapStation.x + swapStation.width);
  expect(area.x - (swapStation.x + swapStation.width)).toBeLessThan(20);
  expect(area.y).toBeLessThan(swapStation.y + swapStation.height);
  expect(area.y + area.height).toBeGreaterThan(swapStation.y);
});

test("market requests spawn cars at CoinGecko, visit Coin Park, and retire without news", () => {
  expect(Check(eventValidation, requested)).toBe(true);
  const events = new AppEvent();
  const market = new MarketDelivery();
  const news = new NewsCity();
  const stop = market.connect(events);
  news.connect(events);
  let newsDeliveries = 0;
  events.addEventListener("news:delivered", () => newsDeliveries++);

  events.dispatchEvent(requested);
  expect(market.snapshot.vehicles).toHaveLength(1);
  expect(market.snapshot.vehicles[0].position).toEqual(coinGeckoSlot.bay);
  events.dispatchEvent(requested);
  expect(market.snapshot.vehicles).toHaveLength(2);
  expect(market.snapshot.outlets).toHaveLength(1);

  let visited = false;
  let returning = false;
  for (let time = 0; time < 60_000; time += 50) {
    market.advance(50);
    for (const car of market.snapshot.vehicles) {
      if (car.delivering) {
        expect(car.position).toEqual(marketDeliveryPoint);
        visited = true;
      }
      if (car.heading.x === 1) returning = true;
    }
  }
  expect(visited).toBe(true);
  expect(returning).toBe(true);
  expect(market.snapshot.vehicles).toHaveLength(0);
  expect(news.vehicles).toHaveLength(0);
  expect(newsDeliveries).toBe(0);
  expect(market.snapshot.delivered).toBeNull();
  stop();
  events.dispatchEvent(requested);
  expect(market.snapshot.vehicles).toHaveLength(0);
});

test("news sources cannot claim the CoinGecko plot", () => {
  const events = new AppEvent();
  const news = new NewsCity();
  news.connect(events);
  for (let index = 0; index < 8; index++) {
    events.dispatchEvent({
      type: "news:item",
      sourceUrl: `https://news.example/${index}`,
      sourceDisplayName: `News ${index}`,
      identity: "a",
      title: "Headline",
      cursor: index + 1,
    });
  }
  expect(news.outlets).toHaveLength(7);
  expect(
    news.outlets.some(({ slot }) => slot.index === coinGeckoSlot.index),
  ).toBe(false);
});

test("CoinGecko request activity includes failures, but not Coinbase fallback requests", async () => {
  let activity = 0;
  const urls: string[] = [];
  const request: typeof fetch = async (input) => {
    const url = String(input);
    urls.push(url);
    return url.includes("coingecko")
      ? new Response(null, { status: 429 })
      : Response.json({ data: { amount: "2" } });
  };
  const onRequest = () => activity++;
  await readSpotPrices(new AbortController().signal, request, onRequest);
  expect(urls).toHaveLength(4);
  expect(activity).toBe(1);

  const cancelled = new AbortController();
  cancelled.abort();
  await expect(
    readSpotPrices(cancelled.signal, request, onRequest),
  ).rejects.toThrow();
  expect(activity).toBe(1);
  expect(urls).toHaveLength(4);
});

test("a review emits one market request even when run is called twice and the API fails", async () => {
  let activity = 0;
  const review = createCoinGeckoReview(
    {
      current: () => ({ accountId: "0.0.123" }),
      subscribe: () => () => {},
    },
    {
      request: async () => new Response(null, { status: 503 }),
      onMarketRequest: () => activity++,
    },
  );
  const run = review.open();
  try {
    const first = run.run();
    expect(run.run()).toBe(first);
    await expect(first).rejects.toThrow();
    expect(activity).toBe(1);
  } finally {
    run.close();
  }
});
