# News

## Notes

- [Specification](spec.md)
- [Durable feature notes](../../docs/features/news.md)

## Decisions-so-far

- [01: Read RSS News Items on wake-up](issues/01-read-rss-news-items-on-wake-up.md) is resolved. The standalone module opens SQLite before ingestion starts, exposes synchronous cursor reads, and emits a shared type-only wake-up after committing a batch. A public-module integration test proves the RSS flow without the API.
- [02: Enable News ingestion and logging in the API host](issues/02-enable-news-in-the-api-host.md) is resolved. Optional configuration enables ingestion and synchronous console logging without replaying stored items. Host composition validates settings before listening and owns listener and module teardown; the executable cleans up on SIGINT/SIGTERM.
- [03: Prevent duplicate News Items across polls and restarts](issues/03-prevent-duplicate-news-items.md) is resolved. Public-module tests verify source-scoped GUID/URL identities, immutable titles, silent duplicate-only and empty polls, persistent deduplication, and insertion-order delivery of older discoveries. Empty RSS GUID elements with attributes now use the URL fallback or skip only that entry instead of failing the poll.
- [04: Support Atom News Sources](issues/04-support-atom-news-sources.md) is resolved. The feed worker uses Atom entry IDs before article URLs, reusing the existing host configuration, SQLite storage, shared wake-up, and cursor reads. A local Atom integration fixture verifies identity selection, skipped entries, committed batch reads, and deduplication across polls and restarts.
- [05: Handle slow polls, failures, and shutdown](issues/05-handle-slow-polls-failures-and-shutdown.md) is resolved. Public-module HTTP tests verify non-overlapping polls, completion-relative scheduling, logged failures and recovery, and cancellation without late writes or wake-ups. Failed HTTP response bodies are canceled before retrying so streaming error responses do not leave connections open.

## Fog

- News implementation tickets 01–05 are resolved.
- Frontend validation currently fails in unchanged `apps/web/tests/building.spec.ts:20` because its canvas locator matches two elements; see ticket 05's validation notes. This remains outside the News implementation.
