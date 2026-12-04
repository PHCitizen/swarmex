# Multiple News Sources

Status: ready-for-agent

## Problem Statement

The News module monitors exactly one configured RSS/Atom News Source. Adding a second
publisher (for example a crypto feed alongside BBC) requires code changes, so operators
cannot ingest two feeds at once.

## Solution

Replace the single `source` config object with an ordered `sources` array. The News
module starts one independent feed worker per source. Storage already deduplicates by
`(source_url, identity)`, so sources do not collide and each logged item keeps its own
configured display name. A source is added, removed, or retuned through configuration
only.

## User Stories

1. As a backend operator, I want to configure several News Sources, so that I can ingest
   BBC and a crypto feed at the same time without changing code.
2. As a backend operator, I want each News Source to keep its own URL, display name, and
   polling interval, so that publishers can be polled at different cadences.
3. As a News subscriber, I want items from every source in one insertion-ordered stream,
   so that the existing cursor and wake-up contract is unchanged.
4. As a backend operator, I want each source to poll, fail, and retry independently, so
   that one broken feed does not stop the others.
5. As a backend operator, I want an empty or malformed `sources` array to fail startup
   clearly, so that a misconfigured feed list is not mistaken for working ingestion.

## Implementation Decisions

- `news.sources` is a non-empty array. Each entry has `url`, `displayName`, and integer
  `pollIntervalMs`, validated exactly as the previous single `source`.
- `createNews` accepts `sources: FeedSource[]` and starts one feed worker per entry.
  Workers remain independent; the module stops all of them and closes SQLite once.
- Storage and events are unchanged: dedup is scoped to each source URL, the insertion
  cursor is global across sources, and `news:added` still carries no payload.
- The host logger already reads `sourceDisplayName` per row, so no logger change.

## Out of Scope

- Non-RSS/Atom source types, scraping, paid APIs, and cross-source story matching.
- Per-source durable subscriber cursors.

## Further Notes

CoinGecko's own news API requires an Analyst+ paid plan and its site is behind
Cloudflare, so the second source is a keyless crypto RSS publisher (CoinDesk).
