import assert from "node:assert/strict";
import { test } from "node:test";
import { startApiHost } from "../src/api-host";

const observedAt = "2026-05-20T12:00:00.000Z";

test("the public snapshot preserves covered observations when markets or histories are missing", async (t) => {
  const host = await startApiHost({
    config: { allowedHosts: [] },
    port: 0,
    hostname: "127.0.0.1",
    coingecko: {
      apiKey: "fake",
      now: () => Date.parse(observedAt),
      fetch: async (input) => {
        const { pathname } = new URL(String(input));
        if (pathname.endsWith("/markets"))
          return Response.json([
            { id: "bitcoin", current_price: 100 },
            { id: "saucerswap", current_price: 0.04 },
          ]);
        if (pathname.includes("/bitcoin/"))
          return Response.json({ prices: [[1779148800000, 90]] });
        return new Response(null, { status: 404 });
      },
    },
  });
  t.after(() => host.stop());
  const response = await fetch(`${host.url}/api/coingecko/snapshot`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    observedAt,
    assets: {
      bitcoin: {
        priceUsd: 100,
        volume24hUsd: null,
        marketCapUsd: null,
        fdvUsd: null,
        closes: [{ at: 1779148800000, priceUsd: 90 }],
      },
      saucerswap: {
        priceUsd: 0.04,
        volume24hUsd: null,
        marketCapUsd: null,
        fdvUsd: null,
        closes: [],
      },
    },
  });
});
