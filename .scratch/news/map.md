# News

## Notes

- [Specification](spec.md)
- [Durable feature notes](../../docs/features/news.md)

## Decisions-so-far

- [01: Read RSS News Items on wake-up](issues/01-read-rss-news-items-on-wake-up.md) is resolved. The standalone module opens SQLite before ingestion starts, exposes synchronous cursor reads, and emits a shared type-only wake-up after committing a batch. A public-module integration test proves the RSS flow without the API.

## Fog

- API composition and broader behavioral coverage remain in tickets 02–05.
