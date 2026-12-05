# Post-review findings

## Spec review

1. A flat SMA200 now equals the constant close exactly. The held-HBAR regression covers strict equality while BTC outperforms it.
2. A successful HTTP response with no configured observations is a failed refresh. Route tests cover cold misses and preserving the last good timestamp and data.
3. Snapshot age is checked before delegation, after the child returns, and at publication. A browser test advances the clock while the reviewer has the evidence and verifies that chat reports unavailability, not signals.
4. An explicit swap can include percentage slippage. Browser coverage checks quote access and absence of Council or previous review context; the existing swap adapter tests cover passing slippage through and manual confirmation.
5. Direct natural requests such as “Give me a CoinGecko review of my selected Hedera testnet wallet” can delegate. Recognition is deliberately bounded to standalone explicit requests; arbitrary paraphrases are not inferred by the provider, which would weaken the authorization boundary.

## Standards review

1. Keep the one documented durable API exception for `run_coingecko_review`: the child must be owned by the executing tool task and run while the parent waits. Going through the serialized runtime queue would deadlock, and starting an unrelated runtime would lose ownership and cancellation.
2. Swap authorization lives at the runtime boundary. Verdict handlers are bound to the child run; reusable memory resolves its args-only handler once using the caller's scope.
3. Browser storage owns note validation, namespace, and structured read/write operations. Only its thin handler serializes for the model.
4. The registry composes both child tools into one run-specific extension. The reviewer owns its install, attachment, and cleanup.
5. Worked indicator arithmetic, missing histories, and rule boundaries are tested directly via `decideWallet`. Browser tests still cover delegation, disclosure boundaries, and chat outcomes.
6. Browser isolation asserts allowed capabilities independent of order, and unchanged verdicts rather than an exact rejection string or user-message count.
7. Declined to restore dialogue/history on swap turns. Even if untrusted text cannot grant a tool, it could steer the arguments of an already authorized swap; prior review data could also cross accounts. Spec and Council docs now distinguish ordinary dialogue from isolated actions.
8. Keep the spec's browser-local persistence without enabling storage of the raw account ID: note keys are hashed, note writes recheck the account and active run, and chat discloses this separately from remembered credentials. No preview-key migration on this unpublished branch; preview users can clear site data.
9. Documented server-only `COINGECKO_API_KEY` setup, review behavior, and privacy under Features, linked from the README and Council chat.
10. Added child ticket types and numbered dependencies without touching statuses or acceptance checklists.
11. The shared snapshot package owns the reviewed market IDs; the browser must provide an explicit token mapping for each reviewed market.
12. Extracted parent review orchestration from the provider lifecycle, without adding a runtime, queue, or provider configuration.
13. Removed unused decimals from Mirror Node balance reads; reviewed token metadata supplies precision.
14. Renamed the CoinGecko JSON fetch helper to show its upstream scope.
15. Indicator calculation now owns a named result shape shared by the rules and report. Formatting retains an explicit field list to preserve labels and units.
16. Removed the combined Council action extension: a turn can grant only one action.
