import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { startApiHost } from "../src/api-host";
import type { CoinGeckoOptions } from "../src/market/coingecko";

const minute = 60_000;
const observedAt = Date.parse("2026-05-20T12:00:00Z");
const yesterday = Date.parse("2026-05-19T00:00:00Z");
const snapshot = {
  observedAt: "2026-05-20T12:00:00.000Z",
  assets: {
    "hedera-hashgraph": {
      priceUsd: 0.12,
      volume24hUsd: null,
      marketCapUsd: null,
      fdvUsd: null,
      closes: [{ at: yesterday, priceUsd: 0.11 }],
    },
  },
};

async function cachePath(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "swarmex-coingecko-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "cache.json");
}

async function startMarket(t: TestContext, coingecko: CoinGeckoOptions) {
  const host = await startApiHost({
    config: { allowedHosts: [] },
    port: 0,
    hostname: "127.0.0.1",
    coingecko: { apiKey: "fake", ...coingecko },
  });
  t.after(() => host.stop());
  return {
    stop: host.stop,
    read: () => fetch(`${host.url}/api/coingecko/snapshot`),
  };
}

const upstream: typeof fetch = async (input) =>
  String(input).includes("/markets?")
    ? Response.json([{ id: "hedera-hashgraph", current_price: 0.12 }])
    : Response.json({ prices: [[yesterday, 0.11]] });

async function expectSnapshot(response: Response, expected: unknown) {
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), expected);
}

test("a restarted API reuses the saved snapshot without fetching until its original freshness window ends", async (t) => {
  const path = await cachePath(t);
  const first = await startMarket(t, {
    cachePath: path,
    now: () => observedAt,
    fetch: upstream,
  });
  await expectSnapshot(await first.read(), snapshot);
  await first.stop();
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), snapshot);

  let now = observedAt + 15 * minute - 1;
  let requests = 0;
  let failRefresh = true;
  const restarted = await startMarket(t, {
    cachePath: path,
    now: () => now,
    fetch: async (input) => {
      requests++;
      return failRefresh
        ? new Response(null, { status: 429 })
        : upstream(input);
    },
  });
  await expectSnapshot(await restarted.read(), snapshot);
  assert.equal(requests, 0);

  now++;
  await expectSnapshot(await restarted.read(), { ...snapshot, stale: true });
  assert.equal(requests, 1);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), snapshot);

  now = observedAt + 60 * minute + 1;
  assert.equal((await restarted.read()).status, 503);
  failRefresh = false;
  const refreshed = { ...snapshot, observedAt: new Date(now).toISOString() };
  await expectSnapshot(await restarted.read(), refreshed);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), refreshed);
});

test("an invalid cache is replaced by a successful refresh", async (t) => {
  const path = await cachePath(t);
  await writeFile(
    path,
    JSON.stringify({ ...snapshot, assets: { bitcoin: {} } }),
  );
  const market = await startMarket(t, {
    cachePath: path,
    now: () => observedAt,
    fetch: upstream,
  });
  await expectSnapshot(await market.read(), snapshot);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), snapshot);
});
