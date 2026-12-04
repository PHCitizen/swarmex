# 01: Read RSS News Items on wake-up

**What to build:** A subscriber can start the News module against a configured RSS News Source and read committed News Items from SQLite when it receives a wake-up. Prove the flow through the public News module, without starting the API.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Creating the News module opens the configured SQLite file without polling. The subscriber can capture its cursor and register before starting the worker.
- [ ] Starting the worker immediately polls a local RSS feed and stores previously unseen News Items, including items published before startup. The worker owns its schedule and hands fetched items to the module for storage.
- [ ] The module emits the shared `news:added` event only after commit. Its only field is the event type; a subscriber can read multiple items from the committed batch during the callback.
- [ ] A read after a cursor returns the expected titles and configured source display names in insertion order. Readers at different positions receive the expected subsets.
- [ ] An integration test uses a local RSS fixture and a temporary on-disk SQLite file, verifies the subscriber-visible behavior, and stops the module cleanly.
