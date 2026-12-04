# 05: Handle slow polls, failures, and shutdown

**What to build:** A News Source keeps working after a temporary failure, never overlaps its own attempts, and can be stopped without leaving fetches or writes running.

**Blocked by:** 01 — Read RSS News Items on wake-up.

**Status:** resolved

- [x] A held-open feed response does not trigger a second poll. The next attempt starts only after the configured interval measured from completion.
- [x] A failed poll is logged and retried after the same interval. A later successful response is stored and is readable on wake-up.
- [x] Stopping cancels a pending wait and aborts an in-flight fetch. No later poll, write, or wake-up occurs, and the module can close its SQLite connection safely.
- [x] Verify timing, recovery, and shutdown through the public News module and a controlled local feed fixture, without asserting private timer or worker details.

## Answer

Kept the worker-owned serial polling loop and abort-aware shutdown. Fixed a resource leak on failed HTTP responses: their bodies are now canceled before the failure is logged and the retry interval begins, preventing a streaming error response from leaving its connection open.

Added five public-module integration tests in `apps/api/tests/news-lifecycle.test.ts`. A local HTTP fixture holds responses open and records request arrival times. Tests verify no overlap across several polling intervals, a full interval after successful or failed completion, failure logging and recovery with committed rows readable on wake-up, cancellation during the polling wait, and request abortion both before headers and during the response body. Shutdown tests reopen the on-disk SQLite file and verify no later polls, writes, wake-ups, or abort-error logs. Timing assertions use observed HTTP arrivals and a small timer-resolution tolerance, not private worker timers.

The streaming-error response test failed before the fix and passed afterward. Validation: all 19 backend tests, `pnpm typecheck`, `pnpm check`, and `git diff --check` pass. The full `pnpm test` run and a separate frontend rerun both report 41 passing frontend tests and one failure in unchanged `apps/web/tests/building.spec.ts:20`: its canvas locator matches two elements. No frontend code was changed for this ticket.
