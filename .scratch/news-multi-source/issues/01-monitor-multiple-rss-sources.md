# Monitor multiple RSS sources

Status: resolved

Type: task

## Question

Extend the News module to monitor more than one RSS/Atom News Source so BBC and a crypto
feed can be ingested together.

## Acceptance

- `news.sources` is a non-empty array of `{ url, displayName, pollIntervalMs }`.
- One independent worker per source; failures and intervals do not couple sources.
- Items from all sources share one insertion-ordered cursor stream.
- Each logged item keeps its own configured display name.
- Existing single-source behavior, dedup, events, and shutdown are preserved.
- Config validation rejects missing/empty `sources` and malformed entries.
- Tests cover two sources ingesting and logging side by side.

## Answer

`news.sources` replaced the single `news.source`: an ordered, non-empty array validated per
entry, so BBC and a second publisher are added, removed, or retuned through configuration
only. `createNews` starts one worker per source, each with its own schedule and abort
controller, and every worker hands its items to the shared `save(source, items)`, which keeps
deduplication scoped to the source URL while the insertion cursor stays global. Shutdown
stops all workers and closes SQLite once; the host logger reads `sourceDisplayName` per row,
so it needed no change.

Tests in `apps/api/tests/api-host.test.ts` prove two independent feeds logging under their own
display names and sharing one cursor stream, plus unchanged single-source behavior, dedup,
event, and shutdown tests.

Validation caveat: the `SIGTERM` process test fails on Windows only, because
`child.kill("SIGTERM")` terminates the process unconditionally there instead of reaching the
handler; it fails identically on the commit before this work. The shutdown path stays covered
by the in-process lifecycle tests.
