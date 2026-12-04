# Backend News ingestion POC

Status: ready-for-agent

## Problem Statement

The backend cannot yet monitor a News Source, retain the News Items it discovers, or tell subscribers that new items are available. The POC needs to prove that workers can collect News Items on their own schedules and that the backend host can read and log new items without using events to carry article data or replaying old items on every restart.

## Solution

Add an opt-in backend News module that starts independently scheduled worker functions and stores the News Items they discover in a SQLite file. The first worker polls a configured RSS or Atom News Source. When the module commits previously unseen items, it emits a wake-up event. A subscriber uses its own cursor to read what was added since its last successful read. The POC subscriber runs in the backend host and logs each new item's title and source display name.

## User Stories

1. As a backend operator, I want News ingestion to be opt-in, so that my existing API deployment behaves the same without News configuration.
2. As a backend operator, I want to configure a feed URL, display name, and polling interval, so that I can test a News Source without changing code.
3. As a backend operator, I want the POC to accept RSS and Atom, so that I can use a feed I already have.
4. As a backend operator, I want the SQLite file location to be configurable, so that I can retain News Items across restarts.
5. As a backend operator, I want invalid News configuration or an inaccessible database to fail startup clearly, so that I do not mistake a disabled feature for a healthy one.
6. As a backend developer, I want each worker function to own its schedule, so that I can add a worker with a different cadence without changing the host or storage logic.
7. As a backend operator, I want the feed worker to poll immediately after startup, so that I can verify ingestion without waiting one interval.
8. As a backend operator, I want the next feed poll scheduled after the previous attempt finishes, so that a slow request does not create overlapping polls.
9. As a backend operator, I want a failed poll to be logged and retried, so that a temporary feed failure does not permanently stop ingestion.
10. As a backend operator, I want shutdown to cancel future polls and abort an in-flight fetch, so that ingestion does not hold the process open or write against a closed database.
11. As a News subscriber, I want any previously unseen News Item to count as new regardless of publication date, so that I see items that were published before they were discovered.
12. As a News subscriber, I want the same feed entry to be stored only once even when its title changes, so that repeated polls do not produce duplicate alerts.
13. As a News subscriber, I want an entry with neither a feed ID nor an article URL to be skipped without stopping the poll, so that other valid items still arrive.
14. As a News subscriber, I want to be notified only when new items have been committed, so that the items are already readable when I wake up.
15. As a News subscriber, I want notifications to contain no item data, so that I can use stored News Items rather than treating events as a separate data feed.
16. As a News subscriber, I want to read items in insertion order after my own cursor, so that one wake-up can cover multiple items and older articles discovered later are not lost.
17. As a backend operator, I want the host logger to print each new title and configured source name, so that I can verify the end-to-end flow in the console.
18. As a backend operator, I want the logger to skip items already stored when the host starts, so that restarting does not flood the console with old output.
19. As a backend operator, I want the logger ready before the first poll can commit, so that I don't miss that poll's output.
20. As a backend developer, I want the POC logger to use one synchronous drain and ignore wake-ups during that drain, so that it does not start competing reads or queue redundant work.

## Implementation Decisions

- The API host owns composition. Add an optional `news` section to its existing JSON config, with a SQLite file path and News Source settings. Absent configuration does not start the module or change provider-proxy behavior. Invalid configuration or failure to open the database is a startup error.
- The deep News module exposes a single `createNews` factory. Creation opens the database without starting workers. Its instance supports starting and stopping ingestion, capturing the current stored position, and reading News Items after a cursor. The API host captures the initial position and registers the logger before calling `start()`.
- Keep SQLite behind the News module. Use one backend-owned connection to a persistent file. Worker entrypoints are functions, not Node worker threads; they handle fetching and scheduling, not database connections or event dispatch.
- The initial worker reads RSS or Atom. It polls immediately when started, then waits the configured interval from the end of each attempt, including failures. Attempts do not overlap. Poll failures are logged and retried on the next scheduled attempt. Shutdown stops the workers, cancels future polls, aborts an in-flight fetch, and closes the database without permitting late writes.
- Workers call a save function supplied by the News module. The module deduplicates within each News Source by RSS GUID or Atom ID, falling back to the article URL. Skip entries that have neither. A previously stored identity does not count as new when its title changes. Publication time does not determine newness.
- After committing a batch that adds at least one row, the News module dispatches `news:added` on the backend application's event instance, following shared event conventions. The event contains only its type: no title, source, item IDs, counts, or cursor. Duplicate-only, empty, or failed writes do not emit it. One event can cover multiple newly stored items.
- The database assigns a monotonic insertion cursor. Reads after a cursor return items in ascending insertion order, including titles and configured source display names. Each subscriber owns its cursor and advances it after successfully processing a batch.
- The POC subscriber lives in the API host. It starts at the current end of storage, keeps its cursor in memory, and synchronously reads and logs batches until no rows remain. It ignores wake-ups while draining. Unregister the listener at teardown.

## Testing Decisions

- Use the public News module interface as the primary integration seam. Drive it with a local HTTP feed fixture and a temporary on-disk SQLite database. Observe stored News Items through the read interface and capture notifications through the application event interface. Test what callers see, not SQL statements, timer APIs, private parsers, or worker layout.
- Exercise RSS and Atom with worked examples: a first poll with already-published entries, a later poll with duplicates and edited titles, a valid URL fallback, an entry with no identity, and a distinct item with an older publication timestamp. Assert exact titles, source names, and read order. Reopen the SQLite file to verify persistence and deduplication across restart.
- Subscribe before starting and assert that the event has only its type and that rows are readable from within the callback. Verify that an empty or duplicate-only successful poll does not emit, and that a batch with multiple inserts can be consumed from one wake-up. Check that readers with different cursors receive the expected subsets.
- Drive timing and error cases from the same seam: hold a feed response open to show no overlapping poll; release it and verify the next request is not due until the interval after completion; fail a request and observe recovery; stop while a request is pending and observe cancellation and no further polls or late writes. Keep timing deterministic where practical without promoting worker internals into the public interface.
- Check host wiring at the composition seam: no News configuration leaves the API behavior unchanged; invalid News configuration or an unopenable database fails startup; a preseeded database does not cause replay; newly committed items produce the expected console output. Use the existing backend provider-proxy tests as prior art for Node's test runner, controlled local HTTP upstreams, and cleanup hooks.

## Out of Scope

- Browser UI, public News HTTP routes, and forwarding News events to web clients.
- Worker threads, multiple backend processes writing to the same file, and distributed scheduling.
- Feed discovery or source types other than RSS and Atom.
- Cross-source story matching, rewriting stored items when an entry is edited, and filtering by publication recency.
- Durable subscriber cursors, durable event delivery, and inter-process subscriptions.

## Further Notes

The [News feature notes](../../docs/features/news.md) and [News glossary](../../docs/contexts/news/GLOSSARY.md) capture the agreed behavior and terminology. Persistence belongs to SQLite, not to the event stream; only the POC logger's cursor is intentionally reset to the current end of storage on restart.
