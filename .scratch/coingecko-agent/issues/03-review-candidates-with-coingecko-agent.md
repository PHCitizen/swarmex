# 03: Review candidates with the CoinGecko agent

**What to build:** Have the main chat delegate an explicit review request to an isolated CoinGecko agent using the existing completion provider. Return validated structured signals and reasons to the same chat.

**Blocked by:** 02: Expand the review to supported assets and entry signals

**Status:** resolved

- [x] The main chat can invoke the browser reviewer and receive its result while the parent turn waits. Game Characters cannot invoke it. The reviewer has a separate conversation and no swap, signing, or execution tools.
- [x] The reviewer receives the Decision Report and wallet token names and quantities, without account ID, signing key, or raw price history.
- [x] Accept at most one review submission for a run. Require an APPROVE or VETO with a reason for every candidate, rejecting duplicate, missing, or unknown candidate identifiers. The model cannot add candidates, set amounts or stops, or edit the evidence.
- [x] A valid approval is required for BUY; otherwise return `NO_SIGNAL` and the reason. A deterministic SELL is not blocked by the model. Clearly distinguish failed or incomplete reviews from completed reviews.
- [x] Validated signals are authoritative in chat even if the orchestrator's prose disagrees. A prior result or recommendation cannot authorize a later review or a testnet swap. Discard a result if the selected account changes mid-run.
- [x] Headless flow tests cover delegation without a deadlock, approval, veto, malformed or failed review, account changes, and the absence of quote or execution side effects.

## Answer

Integrated in `80472c4`: Delegate through an isolated task-owned browser conversation using the existing completion provider. Validate one verdict per candidate, require BUY approval, preserve deterministic SELL, and discard invalidated runs. Headless tests verify the delegating turn completes without swap side effects.
