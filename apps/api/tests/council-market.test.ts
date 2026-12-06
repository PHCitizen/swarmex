import assert from "node:assert/strict";
import { test } from "node:test";
import { createCouncilMarket } from "../src/market/council";

const now = Date.parse("2026-12-05T12:00:00Z");
function fixture(
  options: {
    stale?: boolean;
    bad?: boolean;
    fundamentals?: boolean;
    offline?: boolean;
  } = {},
) {
  let requests = 0;
  const request: typeof fetch = async (input) => {
    requests++;
    const url = String(input);
    if (url.includes("coingecko"))
      return options.fundamentals === false
        ? new Response("", { status: 429 })
        : Response.json(
            ["bitcoin", "ethereum", "hedera-hashgraph"].map((id) => ({
              id,
              market_cap: 1_000_000,
              circulating_supply: 10_000,
              total_supply: null,
              last_updated: new Date(now).toISOString(),
            })),
          );
    if (options.offline) return new Response("", { status: 503 });
    if (url.endsWith("/ticker"))
      return Response.json({
        bid: options.bad ? "NaN" : "99.9",
        ask: "100",
        price: "100",
        time: new Date(now - (options.stale ? 60_001 : 0)).toISOString(),
      });
    if (url.endsWith("/stats"))
      return Response.json({ open: "98", volume: "1000000" });
    if (url.includes("/candles"))
      return Response.json(
        Array.from({ length: 48 }, (_, i) => [
          (now - i * 3_600_000) / 1000,
          90,
          110,
          98,
          100,
          10,
        ]),
      );
    return Response.json({
      status: "online",
      trading_disabled: false,
      base_increment: "0.01",
    });
  };
  return { request, requests: () => requests };
}

test("council market serves fixed public quotes, completed hourly candles and timestamped fundamentals", async () => {
  const fake = fixture();
  const app = createCouncilMarket({ request: fake.request, now: () => now });
  const response = await app.handle(
    new Request("http://localhost/api/council/market"),
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(
    body.assets.map((asset: { ticker: string }) => asset.ticker),
    ["BTC", "ETH", "HBAR"],
  );
  assert.equal(body.assets[0].bid, 99.9);
  assert.equal(body.assets[0].fundamentals.source, "coingecko");
  assert.equal(body.assets[0].closes.length, 47);
  assert.ok(
    body.assets[0].closes.every(
      (point: { at: number }) => point.at + 3_600_000 <= now,
    ),
  );
  assert.equal(fake.requests(), 13);
});

for (const options of [{ stale: true }, { bad: true }, { offline: true }])
  test(`council market fails closed for ${JSON.stringify(options)}`, async () => {
    const app = createCouncilMarket({
      request: fixture(options).request,
      now: () => now,
    });
    assert.equal(
      (await app.handle(new Request("http://localhost/api/council/market")))
        .status,
      503,
    );
  });

test("missing fundamentals remain null rather than being fabricated", async () => {
  const app = createCouncilMarket({
    request: fixture({ fundamentals: false }).request,
    now: () => now,
  });
  const response = await app.handle(
    new Request("http://localhost/api/council/market"),
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).assets[0].fundamentals, null);
});

test("concurrent market requests coalesce and cache reuse never refreshes timestamps", async () => {
  const fake = fixture();
  let time = now;
  const app = createCouncilMarket({ request: fake.request, now: () => time });
  const request = () =>
    app.handle(new Request("http://localhost/api/council/market"));
  const results = await Promise.all([request(), request()]);
  assert.deepEqual(await results[0].json(), await results[1].json());
  assert.equal(fake.requests(), 13);
  time += 10_000;
  const cached = await (await request()).json();
  assert.equal(cached.observedAt, now);
  assert.equal(fake.requests(), 13);
});
