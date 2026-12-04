# 05: Handle slow polls, failures, and shutdown

**What to build:** A News Source keeps working after a temporary failure, never overlaps its own attempts, and can be stopped without leaving fetches or writes running.

**Blocked by:** 01 — Read RSS News Items on wake-up.

**Status:** ready-for-agent

- [ ] A held-open feed response does not trigger a second poll. The next attempt starts only after the configured interval measured from completion.
- [ ] A failed poll is logged and retried after the same interval. A later successful response is stored and is readable on wake-up.
- [ ] Stopping cancels a pending wait and aborts an in-flight fetch. No later poll, write, or wake-up occurs, and the module can close its SQLite connection safely.
- [ ] Verify timing, recovery, and shutdown through the public News module and a controlled local feed fixture, without asserting private timer or worker details.
