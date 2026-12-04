# News ingestion POC

See the [News glossary](../contexts/news/GLOSSARY.md) for terminology.

- `news/index.ts` exports `createNews(...)`, which opens the database without starting workers. The host captures the current cursor and subscribes the logger before calling `start()`. The module stops its workers and closes SQLite on shutdown.
  - The backend entry point is `apps/api/src/news/index.ts`. Pass `databasePath`, a non-empty `sources` array (`url`, `displayName`, `pollIntervalMs` per source), and the application-owned `events` instance. `currentCursor()` captures the stored position; `readAfter(cursor)` synchronously returns `{ cursor, title, sourceDisplayName }` rows in insertion order. `start()` starts ingestion for every source; await `stop()` before releasing host resources. A stopped instance cannot be restarted.
- Each worker owns its schedule; every feed worker polls immediately, waits its configured interval after each attempt finishes, and never overlaps attempts. Sources are independent: one feed failing or polling slowly does not block another. Failed polls are logged and retried on the next interval. Non-successful HTTP responses have their bodies canceled before logging and waiting to retry, so streaming error bodies do not leave connections open. Shutdown cancels future polls and aborts an in-flight fetch, including a pending response body. The module waits for all workers to finish before closing SQLite; shutdown aborts are not logged as poll failures and cannot produce late writes or wake-ups.
- Each feed is configured with its URL, display name, and polling interval. A worker reads RSS or Atom. An item is identified within its feed by RSS GUID or Atom ID, falling back to the article URL. Missing or blank identities, including empty GUID or ID elements with XML attributes, use the URL fallback; entries with neither are skipped without dropping other valid entries. Identity is scoped to the configured feed URL, not its display name, and persists across SQLite reopens. Changed titles do not make existing entries new or replace their stored titles. The first poll can store entries published before the backend started; an older unseen article discovered later still follows the previous insertion cursor. Sources share one insertion-ordered cursor stream, so subscribers see items from every feed in discovery order.
- Workers hand fetched items to the `news` module. The module deduplicates and saves them in SQLite, then emits a payload-free notification only if new items were committed. One wake-up can cover multiple items; duplicate-only and empty polls emit none.
- The POC listener runs in the backend host and reads titles and source display names from storage for console logging. It starts at the current end of the database, keeps its cursor in memory, and advances it after successfully logging a batch. The cursor tracks insertion order, not publication time. The POC listener drains synchronously until no rows remain and ignores wake-ups while draining.
- News is opt-in through an optional `news` section in the API config, with the SQLite file path and a non-empty list of feed settings. If the section is present but invalid, or the database cannot open, API startup fails with an error. A missing config file is not an error: `server.ts` starts the host with no provider allowlist and no News ingestion, logging `No API config at …`, so the frontend can be run with a plain `pnpm dev`.

## Enable ingestion in the API host

Copy `apps/api/config.example.json` to `apps/api/config.json` and edit its `news` section:

```json
{
  "databasePath": "./news.sqlite",
  "sources": [
    {
      "url": "https://feeds.bbci.co.uk/news/rss.xml",
      "displayName": "BBC News",
      "pollIntervalMs": 60000
    },
    {
      "url": "https://www.coindesk.com/arc/outboundfeeds/rss/",
      "displayName": "CoinDesk",
      "pollIntervalMs": 60000
    }
  ]
}
```

The object above is the value of `news`, alongside the existing `allowedHosts` configuration. Remove `news` entirely to disable ingestion; `null` is not a disabled setting. `sources` must contain at least one entry. Each entry's URL must use HTTP or HTTPS without credentials or a fragment. The path and every display name must not be blank, and each polling interval is an integer from 1 to 2147483647 milliseconds. Add, remove, or retune a publisher by editing this array; no code change is needed.

Use an RSS or Atom feed URL in each `sources[].url`. Workers detect the format from the feed contents; Atom uses the same configuration, SQLite storage, `news:added` notification, and cursor reads, without a format setting or separate host. Every source gets its own worker, so feeds poll on independent schedules and a failing feed does not stop the others.

Every News Source is keyless. CoinGecko's own news is not usable here: `/api/v3/news` needs an Analyst plan or above (the free Demo tier answers 401) and `www.coingecko.com/news` is Cloudflare-protected with no RSS, so the crypto signal comes from a keyless publisher feed such as CoinDesk. Keep the list to feeds that serve full RSS or Atom anonymously; see [ticket 02](../.scratch/news-multi-source/issues/02-coingecko-news-source.md) for the finding.

Run `pnpm dev:api`. SQLite paths are relative to the process working directory (normally `apps/api` for this command), not the config file. The parent directory must already exist. `SWARMEX_API_CONFIG` can select a different JSON config file.

`pnpm --filter @swarmex/api news:count [--source <displayName>] [--limit <n>]` reports stored items per News Source, in config order, plus the newest items for each. It reads the config file the host uses (`SWARMEX_API_CONFIG`, else `apps/api/config.json`) and opens SQLite read-only, so it is safe while the host is running. A configured feed with no items yet shows `0` rather than disappearing, and a stored display name that is no longer configured is marked `(not in config)`. Because the console listener prints only items newer than the startup cursor, this command is the way to answer "is news coming in from a source other than the first one?".

The host logs new items as `[News] <displayName>: <title>`, for example `[News] BBC News: Article title` or `[News] CoinDesk: Article title`. It captures the existing database position before starting ingestion, so a restart does not replay stored items. The logger advances its in-memory cursor only after the entire batch logs successfully; a logging failure leaves that batch eligible for retry on a later wake-up and may repeat lines already printed from it.

`apps/api/src/api-host.ts` owns host composition through `startApiHost(...)`. It validates configuration and opens storage before listening, subscribes the logger before starting workers, and returns the listening `url` and an asynchronous, idempotent `stop()`. Shutdown unregisters the logger, stops ingestion, closes SQLite, and closes the HTTP server. The executable calls this cleanup on SIGINT or SIGTERM. News does not add HTTP routes or send events to browsers.
