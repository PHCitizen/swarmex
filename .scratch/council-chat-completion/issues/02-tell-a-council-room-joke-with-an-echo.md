# 02: Tell a Council Room joke with an echo completion

Type: task

**What to build:** Add an independent extension that turns a council start into one Character speaking a completion result. Prove the behavior using an injected completion class that echoes the prompt, without using a provider.

**Blocked by:** 01 (Acknowledge Character moves).

**Status:** resolved

- [x] On an eligible council start, the extension picks one Character randomly from the injected roster. Both Run Demo and the debugger's Council Start can trigger it.
- [x] The selected Character can proceed immediately if already seated in their assigned Council Room chair. Otherwise, wait for their correlated seating acknowledgment, not the other Characters or a timer. Ignore unrelated acknowledgments; a matching move error ends the attempt without speech.
- [x] The selected Character's Agent requests one short joke through the injected completion instance. On success, dispatch one speech event for that same Character. A rejected completion produces no joke and does not change the script.
- [x] Ignore additional council starts while an attempt is pending, allow another start after it ends, and prevent late speech after teardown.
- [x] Use the real game feed, a fixed random pick, and an echo completion class. Assert the request timing and addressed speech; retain the existing scripted dialogue tests.

## Answer

`registerCouncilJoke` is a standalone extension in `apps/web/src/game/council/council-joke.ts`. It receives the event bus, a read-only roster with each member's chair and `isSeated` predicate, a `ChatCompletion` port, and an optional random source.

On `council:start` it selects one member, captures the latest correlated seating move ID, and waits only for that member's success acknowledgment. Already-seated members skip the wait. A matching `character:move-failed` or a rejected completion ends the attempt without speech. Additional starts are ignored until the attempt ends, and teardown removes listeners and invalidates in-flight requests.

`Game` accepts an optional completion and random source, registering the extension at startup when supplied. `apps/web/tests/council-joke.spec.ts` uses the real feed, a fixed pick, and an echo completion for success timing and addressed speech. It also covers already seated, stale acknowledgments, matching move errors, repeated starts, rejection, and teardown.
