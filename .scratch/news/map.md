# News

## Notes

- [Specification](spec.md)
- [Durable feature notes](../../docs/features/news.md)

## Decisions-so-far

- [01: Read RSS News Items on wake-up](issues/01-read-rss-news-items-on-wake-up.md) is resolved. The standalone module opens SQLite before ingestion starts, exposes synchronous cursor reads, and emits a shared type-only wake-up after committing a batch. A public-module integration test proves the RSS flow without the API.
- [02: Enable News ingestion and logging in the API host](issues/02-enable-news-in-the-api-host.md) is resolved. Optional configuration enables ingestion and synchronous console logging without replaying stored items. Host composition validates settings before listening and owns listener and module teardown; the executable cleans up on SIGINT/SIGTERM.
- [03: Prevent duplicate News Items across polls and restarts](issues/03-prevent-duplicate-news-items.md) is resolved. Public-module tests verify source-scoped GUID/URL identities, immutable titles, silent duplicate-only and empty polls, persistent deduplication, and insertion-order delivery of older discoveries. Empty RSS GUID elements with attributes now use the URL fallback or skip only that entry instead of failing the poll.
- [04: Support Atom News Sources](issues/04-support-atom-news-sources.md) is resolved. The feed worker uses Atom entry IDs before article URLs, reusing the existing host configuration, SQLite storage, shared wake-up, and cursor reads. A local Atom integration fixture verifies identity selection, skipped entries, committed batch reads, and deduplication across polls and restarts.

## Fog

- Worker timing, failure recovery, and shutdown coverage remain in ticket 05.
