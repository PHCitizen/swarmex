# News

## Notes

- [Specification](spec.md)
- [Durable feature notes](../../docs/features/news.md)

## Decisions-so-far

- [01: Read RSS News Items on wake-up](issues/01-read-rss-news-items-on-wake-up.md) is resolved. The standalone module opens SQLite before ingestion starts, exposes synchronous cursor reads, and emits a shared type-only wake-up after committing a batch. A public-module integration test proves the RSS flow without the API.
- [02: Enable News ingestion and logging in the API host](issues/02-enable-news-in-the-api-host.md) is resolved. Optional configuration enables ingestion and synchronous console logging without replaying stored items. Host composition validates settings before listening and owns listener and module teardown; the executable cleans up on SIGINT/SIGTERM.

## Fog

- Broader deduplication, Atom, and worker timing coverage remain in tickets 03–05.
