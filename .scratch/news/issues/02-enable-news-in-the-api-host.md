# 02: Enable News ingestion and logging in the API host

**What to build:** An operator can enable News in the backend config and see newly committed titles and source display names in the host console, without replaying items already in SQLite.

**Blocked by:** 01 — Read RSS News Items on wake-up.

**Status:** resolved

- [x] The optional News config accepts a SQLite file path and a feed URL, display name, and polling interval. With no News config, the existing API behaves as before.
- [x] Invalid News settings or failure to open the SQLite file cause a clear startup error.
- [x] The host captures the current end of storage and registers its listener before starting workers. With a preseeded database, existing items are skipped and the first new batch is logged.
- [x] The host drains synchronously after its in-memory cursor until no rows remain, logs the title and source display name for each item, and advances the cursor only after successfully logging the batch. Wake-ups received during a drain do not start another drain.
- [x] The host unregisters the listener and stops the module at teardown. Composition tests verify opt-in behavior, startup errors, and the no-replay startup path.

## Answer

Added `startApiHost` in `apps/api/src/api-host.ts` and wired the executable to it. The host validates optional News configuration, opens storage before listening, and registers the logger at the existing end of storage before starting ingestion. It preserves provider-proxy validation and behavior when News is omitted.

The synchronous subscriber logs `[News] <source display name>: <title>`, ignores nested wake-ups during a drain, and advances its cursor only after the complete batch logs successfully. Failures are reported without advancing that batch's cursor. Shutdown unregisters the listener, stops News, and closes HTTP; the executable invokes it on SIGINT/SIGTERM.

Added example configuration and [operator setup notes](../../../docs/features/news.md#enable-ingestion-in-the-api-host). The existing local `config.json` remains unchanged, so ingestion stays opt-in.

`apps/api/tests/api-host.test.ts` verifies disabled behavior and provider forwarding, invalid settings and inaccessible SQLite startup failures, restart without replay, batch retry after logging failure, and a real executable process that ingests News and exits cleanly on SIGTERM.

Validation: `pnpm test` (9 backend and 42 frontend tests), `pnpm typecheck`, `pnpm check`, and `git diff --check` pass.
