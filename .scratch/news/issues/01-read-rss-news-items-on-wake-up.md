# 01: Read RSS News Items on wake-up

**What to build:** A subscriber can start the News module against a configured RSS News Source and read committed News Items from SQLite when it receives a wake-up. Prove the flow through the public News module, without starting the API.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Creating the News module opens the configured SQLite file without polling. The subscriber can capture its cursor and register before starting the worker.
- [x] Starting the worker immediately polls a local RSS feed and stores previously unseen News Items, including items published before startup. The worker owns its schedule and hands fetched items to the module for storage.
- [x] The module emits the shared `news:added` event only after commit. Its only field is the event type; a subscriber can read multiple items from the committed batch during the callback.
- [x] A read after a cursor returns the expected titles and configured source display names in insertion order. Readers at different positions receive the expected subsets.
- [x] An integration test uses a local RSS fixture and a temporary on-disk SQLite file, verifies the subscriber-visible behavior, and stops the module cleanly.

## Answer

Implemented `apps/api/src/news/index.ts` with `createNews`, `currentCursor`, `readAfter`, `start`, and asynchronous, idempotent `stop`. The feed worker owns fetching and scheduling; the module owns SQLite transactions and dispatches the shared type-only `news:added` after commit.

`apps/api/tests/news.test.ts` proves the flow without starting the API, using a local RSS fixture and a temporary SQLite file. It checks no polling on creation, already-published items, one wake-up for multiple committed items, exact titles and configured source names, and independent cursor subsets.

Validation: `pnpm test` (4 backend tests and 42 frontend tests), `pnpm typecheck`, and `pnpm check` pass. API composition and the broader deduplication, Atom, and timing scenarios remain in tickets 02–05.
