# 04: Support Atom News Sources

**What to build:** An operator can configure an Atom News Source instead of RSS. Its News Items follow the same SQLite, wake-up, and subscriber read flow without a separate host or event contract.

**Blocked by:** 01 — Read RSS News Items on wake-up.

**Status:** resolved

- [x] The feed worker reads a local Atom fixture and stored titles and the configured source display name are visible through the subscriber read interface.
- [x] Use an Atom entry ID when present and fall back to the article URL. Skip an entry with neither while continuing to ingest valid entries in the same poll.
- [x] An Atom batch that adds News Items produces the same payload-free notification after commit; the subscriber can read those items using the same cursor interface.
- [x] Verify the complete flow with a local Atom feed and temporary SQLite storage, without relying on a live feed.

## Answer

The existing parser already recognizes Atom feeds. Updated the feed worker to use the parsed Atom entry ID before the article URL fallback, retaining string guards for empty XML identity elements. No host configuration, storage schema, or event contract changes were needed.

Added `apps/api/tests/news-atom.test.ts` and a local Atom fixture. The public-module integration test verifies exact titles and configured source names, ID-only entries, ID precedence over changing or shared article URLs, URL fallback, skipped entries without identities, one type-only wake-up with rows readable inside the callback, cursor subsets, silent duplicate polls, and persistence/deduplication after reopening SQLite.

The test failed before the fix because ID-only entries were dropped and entries were deduplicated by URL instead of Atom ID. Validation passes: `pnpm test` (14 backend and 42 frontend tests), `pnpm typecheck`, `pnpm check`, and `git diff --check`.
