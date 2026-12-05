import assert from "node:assert/strict";
import { test } from "node:test";
import { startApiHost } from "../src/api-host";

const route = "/api/coingecko/snapshot";
const day = 86_400_000;
const observedAt = Date.parse("2026-05-20T12:00:00Z");

test("concurrent callers share one snapshot and a request at 15 minutes refreshes it", async (t) => {
  let now = observedAt;
  let marketReads = 0;
  const host = await startApiHost({
    config: { allowedHosts: [] },
    port: 0,
    hostname: "127.0.0.1",
    coingecko: {
      apiKey: "fake",
      now: () => now,
      fetch: async (url) => {
        if (!String(url).includes("/markets?"))
          return Response.json({ prices: [] });
        const price = ++marketReads;
        await new Promise((resolve) => setTimeout(resolve, 30));
        return Response.json([
          { id: "hedera-hashgraph", current_price: price },
        ]);
      },
    },
  });
  t.after(() => host.stop());
  const read = async () => {
    const response = await fetch(`${host.url}${route}`);
    assert.equal(response.status, 200);
    return response.json();
  };
  const [first, second] = await Promise.all([read(), read()]);
  assert.equal(first.assets["hedera-hashgraph"].priceUsd, 1);
  assert.deepEqual(second, first);
  now += 15 * 60_000 - 1;
  assert.deepEqual(await read(), first);
  now++;
  const refreshed = await read();
  assert.equal(refreshed.observedAt, "2026-05-20T12:15:00.000Z");
  assert.equal(refreshed.assets["hedera-hashgraph"].priceUsd, 2);
});

test("unconfigured CoinGecko does not affect health and the snapshot does not take wallet inputs", async (t) => {
  const host = await startApiHost({
    config: { allowedHosts: [] },
    port: 0,
    hostname: "127.0.0.1",
  });
  t.after(() => host.stop());
  assert.equal((await fetch(`${host.url}${route}`)).status, 503);
  assert.equal((await fetch(`${host.url}${route}?account=0.0.42`)).status, 400);
  assert.equal(await (await fetch(`${host.url}/api/health`)).text(), "ok");
});

test("the public snapshot contains only fixed, normalized USD market observations and completed days", async (t) => {
  const seen: string[] = [];
  const host = await startApiHost({
    config: { allowedHosts: [] },
    port: 0,
    hostname: "127.0.0.1",
    coingecko: {
      apiKey: "server-only-key",
      now: () => observedAt,
      fetch: async (input, init) => {
        const url = new URL(String(input));
        assert.equal(url.origin, "https://api.coingecko.com");
        assert.equal(url.searchParams.get("vs_currency"), "usd");
        assert.equal(
          new Headers(init?.headers).get("x-cg-demo-api-key"),
          "server-only-key",
        );
        seen.push(url.pathname);
        if (url.pathname.endsWith("/markets")) {
          assert.equal(
            url.searchParams.get("ids"),
            "bitcoin,hedera-hashgraph,saucerswap",
          );
          return Response.json([
            {
              id: "bitcoin",
              current_price: 100,
              total_volume: 123,
              market_cap: 400,
              fully_diluted_valuation: 500,
            },
            {
              id: "hedera-hashgraph",
              current_price: 0.12,
              total_volume: 456,
              market_cap: 789,
            },
            { id: "saucerswap", current_price: 0.04 },
            { id: "not-requested", current_price: 12 },
          ]);
        }
        return Response.json({
          prices: [
            [observedAt - day * 1.5, 0.13],
            [observedAt - day / 2, 0.14],
            [observedAt - 1, 0.15],
          ],
          raw: "ignored",
        });
      },
    },
  });
  t.after(() => host.stop());
  const response = await fetch(`${host.url}${route}`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    observedAt: "2026-05-20T12:00:00.000Z",
    assets: {
      bitcoin: {
        priceUsd: 100,
        volume24hUsd: 123,
        marketCapUsd: 400,
        fdvUsd: 500,
        closes: [{ at: observedAt - day * 1.5, priceUsd: 0.13 }],
      },
      "hedera-hashgraph": {
        priceUsd: 0.12,
        volume24hUsd: 456,
        marketCapUsd: 789,
        fdvUsd: null,
        closes: [{ at: observedAt - day * 1.5, priceUsd: 0.13 }],
      },
      saucerswap: {
        priceUsd: 0.04,
        volume24hUsd: null,
        marketCapUsd: null,
        fdvUsd: null,
        closes: [{ at: observedAt - day * 1.5, priceUsd: 0.13 }],
      },
    },
  });
  assert.deepEqual(seen.sort(), [
    "/api/v3/coins/bitcoin/market_chart",
    "/api/v3/coins/hedera-hashgraph/market_chart",
    "/api/v3/coins/markets",
    "/api/v3/coins/saucerswap/market_chart",
  ]);
});
