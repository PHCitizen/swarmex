import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { startApiHost } from "../src/api-host";

const observedAt = Date.parse("2026-05-20T12:00:00Z");
const minute = 60_000;
const unavailable = "CoinGecko market data is unavailable.";

async function marketHost(t: TestContext) {
  let now = observedAt;
  let price = 0.12;
  let markets = 0;
  let emptyMarkets = false;
  let chartFailure: (() => Promise<Response>) | undefined;
  const warnings: string[] = [];
  const host = await startApiHost({
    config: { allowedHosts: [] },
    port: 0,
    hostname: "127.0.0.1",
    coingecko: {
      apiKey: "fake",
      logger: {
        log: () => {},
        warn: (message: string) => warnings.push(message),
      },
      now: () => now,
      fetch: async (url) => {
        if (String(url).includes("/markets?")) {
          markets++;
          if (emptyMarkets) return Response.json([]);
          return Response.json([
            { id: "hedera-hashgraph", current_price: price },
          ]);
        }
        if (chartFailure && String(url).includes("/hedera-hashgraph/"))
          return chartFailure();
        return Response.json({ prices: [] });
      },
    },
  });
  t.after(() => host.stop());
  const read = () => fetch(`${host.url}/api/coingecko/snapshot`);
  return {
    read,
    warnings,
    async snapshot() {
      const response = await read();
      assert.equal(response.status, 200);
      return response.json();
    },
    advance(ms: number) {
      now += ms;
    },
    failCharts(fail = async () => new Response(null, { status: 503 })) {
      chartFailure = fail;
    },
    recover(newPrice: number) {
      price = newPrice;
      chartFailure = undefined;
    },
    returnEmptyMarkets() {
      emptyMarkets = true;
    },
    marketReads: () => markets,
  };
}

async function assertUnavailable(response: Response) {
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: { message: unavailable } });
}

test("empty markets are unavailable without a usable cached snapshot", async (t) => {
  const market = await marketHost(t);
  market.returnEmptyMarkets();
  await assertUnavailable(await market.read());
});

test("empty markets cannot replace a usable cached snapshot", async (t) => {
  const market = await marketHost(t);
  const snapshot = await market.snapshot();
  market.advance(15 * minute);
  market.returnEmptyMarkets();
  assert.deepEqual(await market.snapshot(), { ...snapshot, stale: true });
});

test("a failed refresh can reuse the last success at exactly one hour, then expires", async (t) => {
  const market = await marketHost(t);
  const snapshot = await market.snapshot();
  market.advance(60 * minute);
  market.failCharts(
    async () => new Response("private upstream body", { status: 429 }),
  );
  assert.deepEqual(await market.snapshot(), { ...snapshot, stale: true });
  market.advance(1);
  await assertUnavailable(await market.read());
  assert.deepEqual(market.warnings, [
    "[CoinGecko] Refresh failed: Upstream returned HTTP 429. Serving stale snapshot.",
    "[CoinGecko] Refresh failed: Upstream returned HTTP 429. No usable snapshot.",
  ]);
});

test("fallback age is checked when refresh fails, not when it starts", async (t) => {
  const market = await marketHost(t);
  await market.snapshot();
  market.advance(59 * minute);
  market.failCharts(async () => {
    market.advance(minute + 1);
    return new Response(null, { status: 503 });
  });
  await assertUnavailable(await market.read());
});

test("concurrent callers share a failed refresh, and the next success restores fresh data", async (t) => {
  const market = await marketHost(t);
  const snapshot = await market.snapshot();
  market.advance(15 * minute);
  market.recover(0.13);
  market.failCharts(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
    return new Response(null, { status: 503 });
  });
  const stale = { ...snapshot, stale: true };
  assert.deepEqual(await Promise.all([market.snapshot(), market.snapshot()]), [
    stale,
    stale,
  ]);
  assert.equal(
    market.marketReads(),
    2,
    "only one shared refresh after priming",
  );

  market.advance(minute);
  market.recover(0.14);
  const recovered = await market.snapshot();
  assert.equal(recovered.observedAt, "2026-05-20T12:16:00.000Z");
  assert.equal(recovered.assets["hedera-hashgraph"].priceUsd, 0.14);
  assert.notEqual(recovered.stale, true);

  market.advance(15 * minute);
  market.failCharts();
  assert.deepEqual(await market.snapshot(), { ...recovered, stale: true });
});

test("a failed first refresh is unavailable and does not block a later success", async (t) => {
  const market = await marketHost(t);
  market.failCharts();
  await assertUnavailable(await market.read());

  market.recover(0.14);
  const recovered = await market.snapshot();
  assert.equal(recovered.assets["hedera-hashgraph"].priceUsd, 0.14);
  assert.notEqual(recovered.stale, true);
});
