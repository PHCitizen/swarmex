# News ingestion POC

See the [News glossary](../contexts/news/GLOSSARY.md) for terminology.

- `news/index.ts` exports `createNews(...)`, which opens the database without starting workers. The host captures the current cursor and subscribes the logger before calling `start()`. The module stops its workers and closes SQLite on shutdown.
  - The backend entry point is `apps/api/src/news/index.ts`. Pass `databasePath`, a `source` (`url`, `displayName`, `pollIntervalMs`), and the application-owned `events` instance. `currentCursor()` captures the stored position; `readAfter(cursor)` synchronously returns `{ cursor, title, sourceDisplayName }` rows in insertion order. `start()` starts ingestion; await `stop()` before releasing host resources. A stopped instance cannot be restarted.
- Each worker owns its schedule; the feed worker polls immediately, waits its configured interval after each attempt finishes, and never overlaps attempts. Failed polls are logged and retried on the next interval. Non-successful HTTP responses have their bodies canceled before logging and waiting to retry, so streaming error bodies do not leave connections open. Shutdown cancels future polls and aborts an in-flight fetch, including a pending response body. The module waits for its worker to finish before closing SQLite; shutdown aborts are not logged as poll failures and cannot produce late writes or wake-ups.
- A feed is configured with its URL, display name, and polling interval. The first worker reads RSS or Atom. An item is identified within its feed by RSS GUID or Atom ID, falling back to the article URL. Missing or blank identities, including empty GUID or ID elements with XML attributes, use the URL fallback; entries with neither are skipped without dropping other valid entries. Identity is scoped to the configured feed URL, not its display name, and persists across SQLite reopens. Changed titles do not make existing entries new or replace their stored titles. The first poll can store entries published before the backend started; an older unseen article discovered later still follows the previous insertion cursor.
- Workers hand fetched items to the `news` module. The module deduplicates and saves them in SQLite, then emits a payload-free notification only if new items were committed. One wake-up can cover multiple items; duplicate-only and empty polls emit none.
- The POC listener runs in the backend host and reads titles and source display names from storage for console logging. It starts at the current end of the database, keeps its cursor in memory, and advances it after successfully logging a batch. The cursor tracks insertion order, not publication time. The POC listener drains synchronously until no rows remain and ignores wake-ups while draining.
- News is opt-in through an optional `news` section in the API config, with the SQLite file path and feed settings. If the section is present but invalid, or the database cannot open, API startup fails with an error.

## Enable ingestion in the API host

Copy `apps/api/config.example.json` to `apps/api/config.json` and edit its `news` section:

```json
{
  "databasePath": "./news.sqlite",
  "source": {
    "url": "https://feeds.bbci.co.uk/news/rss.xml",
    "displayName": "BBC News",
    "pollIntervalMs": 60000
  }
}
```

The object above is the value of `news`, alongside the existing `allowedHosts` configuration. Remove `news` entirely to disable ingestion; `null` is not a disabled setting. The feed URL must use HTTP or HTTPS without credentials or a fragment. The path and display name must not be blank, and the polling interval is an integer from 1 to 2147483647 milliseconds.

Use an RSS or Atom feed URL in `source.url`. The worker detects the format from the feed contents; Atom uses the same configuration, SQLite storage, `news:added` notification, and cursor reads, without a format setting or separate host.

Run `pnpm dev:api`. SQLite paths are relative to the process working directory (normally `apps/api` for this command), not the config file. The parent directory must already exist. `SWARMEX_API_CONFIG` can select a different JSON config file.

The host logs new items as `[News] BBC News: Article title`. It captures the existing database position before starting ingestion, so a restart does not replay stored items. The logger advances its in-memory cursor only after the entire batch logs successfully; a logging failure leaves that batch eligible for retry on a later wake-up and may repeat lines already printed from it.

`apps/api/src/api-host.ts` owns host composition through `startApiHost(...)`. It validates configuration and opens storage before listening, subscribes the logger before starting workers, and returns the listening `url` and an asynchronous, idempotent `stop()`. Shutdown unregisters the logger, stops ingestion, closes SQLite, and closes the HTTP server. The executable calls this cleanup on SIGINT or SIGTERM. News does not add HTTP routes or send events to browsers.
