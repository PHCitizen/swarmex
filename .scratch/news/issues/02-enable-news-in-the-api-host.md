# 02: Enable News ingestion and logging in the API host

**What to build:** An operator can enable News in the backend config and see newly committed titles and source display names in the host console, without replaying items already in SQLite.

**Blocked by:** 01 — Read RSS News Items on wake-up.

**Status:** ready-for-agent

- [ ] The optional News config accepts a SQLite file path and a feed URL, display name, and polling interval. With no News config, the existing API behaves as before.
- [ ] Invalid News settings or failure to open the SQLite file cause a clear startup error.
- [ ] The host captures the current end of storage and registers its listener before starting workers. With a preseeded database, existing items are skipped and the first new batch is logged.
- [ ] The host drains synchronously after its in-memory cursor until no rows remain, logs the title and source display name for each item, and advances the cursor only after successfully logging the batch. Wake-ups received during a drain do not start another drain.
- [ ] The host unregisters the listener and stops the module at teardown. Composition tests verify opt-in behavior, startup errors, and the no-replay startup path.
