## Summary

One News Source became many. `news.source` is now `news.sources`, and each entry gets its own worker: BBC and a keyless crypto wire ingest side by side into one insertion-ordered cursor stream.

```diff
 createNews
   open SQLite (append-only, UNIQUE(source_url, identity))
   currentCursor / readAfter
   start()
-    startOneWorker(source)
+    sources.map(source =>
+      startFeedWorker(source, items => save(source, items)))
   stop()
-    await oneWorker()
+    await Promise.all(workers.map(stop))
     close SQLite
```

Storage and events are untouched: identity stays scoped to the configured feed URL, dedup and the `news:added` wake-up work exactly as before, so a second publisher needed no schema or cursor change.

```text
apps/api/
├── config.example.json     # BBC + CoinDesk, one entry per wire
├── package.json            # + news:count
├── scripts/news-count.ts   # NEW: items per source, read-only
└── src/news/
    ├── config.ts           # sources[]: non-empty, per-entry validation
    ├── feed-worker.ts      # unchanged
    └── index.ts            # one worker per source, shared save()
```

The new `pnpm news:count` answers "is anything arriving besides BBC?" without guessing:

```text
source    items  last cursor
BBC News     32           32
CoinDesk     25           57
```

## Evidence

- **Before:** single source only — `news.source` was one object, one worker, and the config rejected a second publisher. `pnpm --filter @swarmex/api test` → 18 pass / 1 fail (19 tests).
  **After:** `pnpm --filter @swarmex/api test` → 19 pass / 1 fail (20 tests). The failure is the pre-existing, Windows-only `SIGTERM` process test (`child.kill("SIGTERM")` terminates unconditionally on Windows, so the handler never runs — reproduced on `d767ef3` before this work).

Live run against `config.example.json`, host log filtered per source:

```text
32  [News] BBC News:
25  [News] CoinDesk:
 0  Could not poll News Source
```

And from storage, the reason the crypto rows exist independently:

```text
CoinDesk  #57  Bitcoin falls under $57,000 on quantum fears, renewed 50bps Fed hike talk
CoinDesk  #56  Japan's Next Technology has sold 1,300 bitcoin in eight days to pay for AI work
CoinDesk  #55  The U.S. just issued a quantum security warning that could put bitcoin's math to the test
```

New coverage in `apps/api/tests/api-host.test.ts`: two feeds logging under their own display names while sharing one cursor stream. Existing dedup, Atom, retry, slow-poll, and shutdown suites are unchanged and still pass.

## Merge Danger

**Door:** two-way

Config-only change for operators (`source` → `sources`), and the SQLite schema is untouched, so rolling back is a revert plus restoring the old single-source config. The one thing a revert costs is a `config.json` written in the new shape — it must be edited back by hand, since a stale `sources` key fails validation loudly rather than silently.

**Blast Radius:** contained

Ingestion and the console listener only; no HTTP routes, no browser events, no storage migration. Existing databases keep deduplicating, so restarting on the new code does not replay stored items. Two caveats: `sources` must be non-empty, so an empty array fails startup instead of quietly ingesting nothing, and the crypto wire is third-party and bot-protected — CoinDesk answered 429 to `curl` during review while Node's `fetch` got 200, so a future rate-limit shows up as a logged poll failure for that feed alone. CoinGecko's own news was ruled out and stays out: `/api/v3/news` needs an Analyst+ key and the site is Cloudflare-protected with no RSS (see `.scratch/news-multi-source/issues/02-coingecko-news-source.md`, `wontfix`).
