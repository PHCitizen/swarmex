# Trade Council: Ward-reviewed swaps in chat

Status: ready-for-agent

## Problem Statement

Tess, the Portfolio Manager, can recommend a market swap, and Ward, the Risk Reviewer, can explain whether it needs review. Those results are informational: users have to recreate the swap in chat, can’t distinguish a prohibited trade from one that needs approval, and can’t opt in to automatic execution under their wallet’s rules. Chat also has one swap slot, so adding Council quotes to it would risk replacing a manual quote the user is already reviewing.

## Solution

Tess hands her recommendation to Ward. Ward uses a dedicated `swap` tool to obtain a fresh quote for the same pair and exact input amount, then evaluates that quote against the selected wallet’s Ward rules. Chat shows Ward’s verdict and rationale. A rejected recommendation creates no swap entry. An executable quote appears in chat through `SwapSession`: it either awaits the user’s confirmation or, for a `PASS` with wallet auto-spend enabled, executes automatically. Multiple swap entries coexist; chat shows one selected entry at a time.

| Ward’s verdict | Auto-spend on | Auto-spend off (default) |
| --- | --- | --- |
| `PASS` | Execute automatically | Require manual confirmation |
| `REVIEW_REQUIRED` | Require manual confirmation | Require manual confirmation |
| `REJECT` | Show reason; no swap entry | Show reason; no swap entry |

The table assumes a live matching quote and an unchanged wallet context. Ward’s verdict and the swap’s execution status are separate: `PASS` with auto-spend off still shows `PASS`, alongside **Manual confirmation required**. Only **Allow agent to auto-spend based on rules** grants wallet-level permission for automatic execution.

## User Stories

1. As a wallet user, I want Tess to recommend a swap without executing it, so that the Portfolio Manager and Risk Reviewer keep distinct responsibilities.
2. As a wallet user, I want Ward to receive Tess’s recommendation before requesting a fresh quote, so that Ward checks the trade Tess actually proposed.
3. As a wallet user, I want Ward’s tool bound to the recommended pair and exact input amount, so that it cannot substitute a different trade.
4. As a wallet user, I want Ward to evaluate the actual fresh quote, so that the displayed verdict applies to the terms that can execute.
5. As a wallet user, I want Ward to apply my saved rules without a separate app-defined cap, so that I control the restrictions Ward considers.
6. As a wallet user, I want an explicit prohibition to result in `REJECT`, so that a prohibited recommendation never becomes actionable in chat.
7. As a wallet user, I want an approval rule to result in `REVIEW_REQUIRED`, so that I can still decide whether to make that trade.
8. As a wallet user, I want missing rules, insufficient evidence, or an unavailable Ward decision to require review, so that uncertainty is never an automatic pass.
9. As a player, I want Ward’s verdict and reason visible in chat even when there is no swap entry, so that I can understand what the Council decided.
10. As a wallet user, I want to opt in to auto-spend separately for each testnet wallet, so that one wallet’s permission does not carry over to another.
11. As a wallet user, I want auto-spend off by default, so that signing credentials alone do not enable unattended execution.
12. As a wallet user, I want a live `PASS` quote to execute without a click when auto-spend is enabled, so that Ward can act under my rules.
13. As a wallet user, I want a `PASS` quote to remain manual when auto-spend is off, so that I can see Ward’s decision without authorizing a trade.
14. As a wallet user, I want `REVIEW_REQUIRED` to remain manual even with auto-spend on, so that approval rules are respected.
15. As a wallet user, I want the existing review and confirm controls on a manual entry, so that I can check the amounts, signing account, and transaction costs before approving.
16. As a wallet user, I want no confirm button when Ward cannot obtain a usable quote, so that nothing stale or unreviewed is actionable.
17. As a chat user, I want manual and Council swap entries to coexist, so that a Council meeting cannot overwrite my pending swap.
18. As a chat user, I want to select one swap entry at a time, so that I can focus on its quote or outcome without losing the others.
19. As a chat user, I want a new entry not to interrupt the quote I’m reviewing, so that I don’t accidentally confirm a different swap.
20. As a wallet user, I want automatic execution to wait for an in-flight swap rather than submit concurrently, so that attempts for my wallet do not overlap.
21. As a wallet user, I want a queued automatic swap to recheck validity before its turn, so that stale terms, changed rules, or revoked permission cannot lead to submission.
22. As a wallet user, I want automatic entries to show waiting, skipped, and transaction outcomes, so that I know whether a `PASS` was actually submitted.
23. As a wallet user, I want each reviewed quote to authorize at most one attempt, so that duplicate results and page reloads don’t replay the trade.
24. As a wallet user, I want existing transaction outcomes and HashScan links in chat, so that I can check what settled or investigate an unknown outcome.
25. As a wallet user, I want credentials kept out of Ward’s tool and prompt, so that the configured model provider receives only the evidence needed to review the trade.

## Implementation Decisions

- **Keep Tess’s recommendation informational.** Preserve the existing debate, wallet and balance checks, and Tess’s informational quote process. Start Ward’s quote flow only for the single actionable recommendation. Tess’s quote is not the executable quote and cannot stand in for a failed Ward quote.
- **Give Ward a narrow quote capability.** The Council runtime exposes `swap` only to the active Ward review. Bind its one quote request to Tess’s pair, exact input amount, and wallet context; the model cannot change terms, pick a wallet, or sign. Keep the fresh quote provisional and give Ward its actual terms before accepting the final verdict. Validate the quote against the bound request and its expiry. Use the existing agent-tool builder and domain-adapter conventions; the ordinary chat tool does not gain automatic execution access.
- **Separate verdict from authorization.** Accept a structured verdict with a rationale; use it to render Ward’s floor dialogue and chat entry, never parse spoken text or a tool summary for execution. Ward alone interprets wallet-scoped rules. A clear prohibition takes precedence over a rule merely requiring approval. Missing or insufficient evidence, missing rules, invalid output, or timeout falls back to `REVIEW_REQUIRED`. If a live matching quote already exists, it can enter manual review; otherwise show the reason without actionable controls. No duplicate or late result may publish or submit a swap.
- **Publish only after the verdict.** A provisional quote stays out of the chat-visible session. `REJECT` leaves existing `SwapSession` entries untouched. Publish the exact quote Ward saw for other verdicts only while it is live. Do not silently refresh or replace a Council quote under the same verdict. Keep verdict, rationale, quote, and execution state attributable to a single entry.
- **Use explicit wallet permission.** Keep **Allow agent to auto-spend based on rules** off by default and scoped to the selected testnet wallet. Change it through user-controlled Settings, not through model tools or memory. Do not add a deterministic rule interpreter or an extra spend cap. A `PASS` with permission off enters the manual flow and is not promoted automatically if the setting is later enabled.
- **Keep multiple entries behind the swap interface.** Preserve independent quote, review, and attempt state per entry. Chat displays a selector and one entry’s details and controls at a time. Inserting another entry must not change an existing selection or its confirmation. Confirmation binds to the selected entry’s exact quote and wallet; browsing other entries never authorizes a swap. Manual chat swaps still require the existing human review and confirmation.
- **Reuse the transaction flow.** Automatic and manual execution use the same signing, prerequisite, fee, one-attempt, and outcome handling. Serialize chat and Council submissions for the same testnet wallet. A `PASS` authorized for auto-spend waits internally if another attempt occupies the wallet’s execution slot; it does not enter the manual approval queue. Readiness, submission, skipped attempts, and outcomes are visible in chat rather than inferred from Ward’s verdict.
- **Revalidate at submission.** The automatic path requires the same unexpired quote, unchanged wallet and signing context, unchanged Ward rules, and still-enabled opt-in when the execution slot opens. A wallet switch invalidates pending work even if the original wallet is reselected. If a check fails, record why nothing was submitted; do not retry, silently re-quote, or move that automatic entry to manual review. Follow existing handling of unknown outcomes; do not resubmit an uncertain attempt. Nothing is replayed on page reload.
- **Preserve existing role and dialogue boundaries.** Ward sees the proposed trade, quote evidence, input-token balance share, and Ward rules, not full holdings or signing credentials. The chat still records Council dialogue verbatim and never treats it as a tool instruction. Use the existing speech flow; let the swap module own transaction state.

## Testing Decisions

- **Primary seam: the existing headless Trade Council flow.** Drive an actionable recommendation through Ward with scripted completion, clock, wallet, quote, and transaction adapters. Observe the structured data handed to chat and the quote and execution calls through the real swap interface. Use the Trade Council tests for prior art on role inputs, timed-out completions, and wallet switches. Assert effects and externally visible results, not prompt phrasing or private stages.
- **Prove the order and decision table at that seam.** Use distinct informational and fresh quote terms for the same pair and exact input; verify Ward sees the fresh terms and only that quote can execute. Cover all verdict/opt-in combinations, missing rules, an explicit prohibition versus an approval rule, unusable or expired quotes, and late results. Assert that `REJECT` makes no entry and never disturbs a pre-existing manual entry.
- **Use the existing headless SwapSession and chat swap interfaces for state and races.** Verify independent entries and selection data, exact-entry confirmation, unchanged manual behavior, single-use execution, serialized submissions, and queue invalidation after expiry, rule changes, permission revocation, or a wallet/credential change. Use the existing swap-session and chat-swap tests as prior art for expiry, confirmation snapshots, and transaction outcomes. Confirm that an automatic entry which loses eligibility is skipped, not routed to manual confirmation.
- **Check the Ward tool contract directly.** As with the existing chat swap tool tests, verify schema acceptance, delegation, and error behavior. Show that the tool can only request the quote bound to its live Ward review and that a replay or unrelated runtime cannot use it to start a transaction. Test what data and actions the UI receives; no DOM-order, layout, or selector-rendering tests are required.

## Out of Scope

- Hedera mainnet, additional assets or venues, limit orders, or changes to Tess’s recommendation strategy.
- A deterministic rules engine, structured spend caps, or new model permissions to change wallet auto-spend settings.
- Automatic execution by the ordinary chat guide or by the Debugger, background execution after page exit, or durable queue replay.
- Auto-requoting, retrying, or transferring a prior verdict to new swap terms.

## Further Notes

This supersedes the informational-only outcome of the [original Trade Council spec](../trade-council/spec.md) only for Ward-reviewed swaps. A verdict still is not permission by itself. Update the existing Trade Council, Council chat, agent tool, and browser settings documentation when the behavior ships; preserve the ordinary manual swap and Debugger documentation where their behavior is unchanged.
