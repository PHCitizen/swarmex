# 05: Compare quotes in one batch

**What to build:** Let Tess compare multiple ways to satisfy the same signal and speak one final quoted recommendation at most.

**Blocked by:** 04: Turn the surviving signal into an informational quote

**Status:** resolved

- [x] Submit the bounded set of validated alternatives in a single batch, preserving the surviving signal’s asset and direction and checking each input amount against its balance.
- [x] Tess selects at most one returned live quote that matches its request. She may reject all candidates for poor execution or portfolio fit and explains her choice; there is no fixed price-impact threshold.
- [x] If none is acceptable, Tess says NO_TRADE. No second batch, quote loop, or fallback to a discarded signal.
- [x] Headless tests cover a mixed batch with one selectable quote, a batch with no usable quote, and rejection of otherwise valid quotes. The final quote remains informational.

Spec: [Trade Council](../spec.md).

## Answer

Updated `apps/web/src/game/council/portfolio-manager.ts` so Tess proposes a bounded batch of up to four alternatives (`proposalSchema` with `alternatives`), validates every alternative's direction, orientation (`BUY` output / `SELL` input), supported distinct assets, decimal precision, and strict `< balance` constraint via `validateProposalBatch` before any quoting occurs, and submits the validated batch in parallel via `quoteCandidateBatch` (`Promise.allSettled` + `raceAbort`). Partitioned responses into live matching `exact-in` quotes (`usableQuotes`) and unusable/failed/expired/mismatched entries (`unusableQuotes`), returning `NO_TRADE` immediately without a second completion or batch if none are usable, and otherwise letting Tess compare `candidates` against `holdings` and `market` to return `{ action: "SELECT", candidate_id, rationale }` (validated strictly against `usableQuotes`) or `{ action: "NO_TRADE", reason }` with no fixed price-impact threshold, no second batch, no quote loop, and no fallback to discarded signals. Updated and expanded headless tests in `apps/web/tests/trade-council.spec.ts` to cover parallel batch quoting, a mixed batch with one selectable quote (plus rejecting selection of an unusable `candidate_id`), a batch with no usable quote, rejection of otherwise valid quotes, batch bound / mixed invalid-alternative pre-quote rejection, no fallback to a discarded debate signal, and parallel abort on wallet switch. Verified with `pnpm typecheck` and `pnpm test`.
