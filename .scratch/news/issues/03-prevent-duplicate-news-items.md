# 03: Prevent duplicate News Items across polls and restarts

**What to build:** A subscriber sees previously unseen News Items, not repeats from the same News Source. This remains true after reopening SQLite and when an older article is discovered later.

**Blocked by:** 01 — Read RSS News Items on wake-up.

**Status:** resolved

- [x] Within an RSS News Source, use the GUID when available and fall back to the article URL; skip entries with neither without dropping valid items from the poll.
- [x] Repeated entries, including entries with edited titles, do not add rows or replace the stored item. Duplicate-only or empty batches emit no wake-up.
- [x] Reopening the same SQLite file preserves News Items and their identities. Polling the same feed again does not add those items or emit a wake-up for them.
- [x] A newly discovered item with an earlier publication date is still returned after the prior ingestion cursor.
- [x] Verify through the public News module using a local RSS feed that changes between polls and a temporary SQLite file reopened across module lifecycles.

## Answer

Kept the existing source-scoped SQLite uniqueness and insert-only storage. Fixed RSS identity extraction: an empty GUID with XML attributes can be parsed as an object, causing `entry.guid?.trim is not a function` and dropping the entire poll. Only string identities are now trimmed; a missing GUID uses the article URL, and an entry with neither is skipped.

Added four public-module integration tests in `apps/api/tests/news-deduplication.test.ts`. They cover GUID precedence, URL fallback, missing identities, duplicates within and across polls, immutable stored titles, silent duplicate-only and empty polls, independent source identities, SQLite reopens, and older articles discovered after the cursor. A controlled local HTTP fixture observes the next request to establish poll completion, without arbitrary sleeps or private worker hooks.

The empty-GUID regression failed before the fix and passed afterward. Validation: `pnpm test` (13 backend and 42 frontend tests), `pnpm typecheck`, `pnpm check`, and `git diff --check`.
