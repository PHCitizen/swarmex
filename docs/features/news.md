# News ingestion POC

See the [News glossary](../contexts/news/GLOSSARY.md) for terminology.

- `news/index.ts` exports `createNews(...)`, which opens the database without starting workers. The host captures the current cursor and subscribes the logger before calling `start()`. The module stops its workers and closes SQLite on shutdown.
- Each worker owns its schedule; the feed worker polls immediately, waits its configured interval after each attempt finishes, and never overlaps attempts. Failed polls are logged and retried on the next interval. Shutdown cancels future polls and aborts an in-flight fetch.
- A feed is configured with its URL, display name, and polling interval. The first worker reads RSS or Atom. An item is identified within its feed by RSS GUID or Atom ID, falling back to the article URL. Entries with neither are skipped. Changed titles do not make existing entries new. The first poll can store entries published before the backend started.
- Workers hand fetched items to the `news` module. The module deduplicates and saves them in SQLite, then emits a payload-free notification only if new items were committed. One wake-up can cover multiple items.
- The POC listener runs in the backend host and reads titles and source display names from storage for console logging. It starts at the current end of the database, keeps its cursor in memory, and advances it after successfully logging a batch. The cursor tracks insertion order, not publication time. The POC listener drains synchronously until no rows remain and ignores wake-ups while draining.
- News is opt-in through an optional `news` section in the API config, with the SQLite file path and feed settings. If the section is present but invalid, or the database cannot open, API startup fails with an error.
