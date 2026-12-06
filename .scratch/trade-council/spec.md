# Trade Council: from relevant news to a reviewed market swap recommendation

Status: ready-for-agent

## Problem Statement

Mira can gather the Council and brief it on news that could affect crypto trading, but the meeting ends after the briefing. A user cannot see the Council build a trade thesis, challenge it, and decide whether it translates into a viable swap for the selected wallet. The user wants the Characters to do that work visibly without giving the Council any authority to trade.

## Solution

Extend the existing frontend Council meeting into a five-Character discussion. Mira brings relevant news; Orin proposes and defends trade signals; Sable challenges them; Tess turns at most one surviving signal into an informational, wallet-aware market swap recommendation; Ward flags that recommendation when it needs user attention. `NO_TRADE` is the default. Council chat records the same words the Characters speak. The existing manual swap flow remains separate.

## User Stories

1. As a player, I want relevant news to start the existing Council meeting, so that I do not have to request a debate in chat.
2. As a player, I want Mira to select relevant news rather than independently verify each story, so that the Council can rely on the upstream verification assumption.
3. As a player, I want explicitly `UNCONFIRMED` or `FALSE` news excluded from trade reasoning, so that an item known not to be verified cannot drive a recommendation.
4. As a player, I want Orin and Sable to have distinct jobs and Tess and Ward to have their own visible Characters, so that I can follow who made each judgment.
5. As a player, I want Orin to explain how a development changes the asset's value relative to expectations, so that a recommendation is more than a reaction to a headline.
6. As a player, I want Orin to propose at most three directional signals without selecting swap pairs, so that the debate stays focused on the assets and theses.
7. As a player, I want each thesis to include a horizon, invalidation condition, confidence, and a priced-in estimate when supported, so that I can judge its limits.
8. As a player, I want the Council to use existing CoinGecko observations without inheriting the wallet review's verdict, so that the debate reflects the news at hand.
9. As a player, I want missing fundamentals, liquidity, or other evidence called out, so that estimates do not look like observed facts.
10. As a player, I want Sable to look for the strongest reason each signal will lose, so that agreement is not the default.
11. As a player, I want Sable to check pricing, asset identity, second-order effects, liquidity, upcoming events, and crowding, so that obvious failure modes get explicit consideration.
12. As a player, I want a `BLOCK` to disqualify a signal and a `CAUTION` to require an answer, so that objections have consequences.
13. As a player, I want Orin to select at most one original signal after the debate, so that Tess cannot bypass Sable by choosing a different trade.
14. As a wallet user, I want Orin and Sable to work without wallet balances, so that my positions are only disclosed where they are needed.
15. As a wallet user, I want Tess to see the selected wallet's tokens and balances, so that she can find a counterpart asset I can actually use.
16. As a wallet user, I want Tess to preserve the signal's asset and direction, so that `BUY HBAR` always receives HBAR and `SELL HBAR` always spends it.
17. As a wallet user, I want Tess to choose a size without a user-set cap, so that I do not have to configure a limit before the Council can make a recommendation.
18. As a wallet user, I want the input amount to be positive and strictly below my balance of that input token, so that the Council never recommends spending the entire balance or more.
19. As a wallet user, I want Tess to compare quotes in one batch for the same signal, so that she can compare alternatives without repeatedly quoting or trying discarded signals.
20. As a wallet user, I want Tess to choose at most one live quote matching what she requested, so that the recommendation reflects a real quoted pair and amount.
21. As a wallet user, I want Tess to explain her selection or reject all quotes for poor execution or portfolio fit, so that a technically valid quote is not automatically a recommendation.
22. As a wallet user, I want unusable market data, unreadable balances, or no usable quote to result in `NO_TRADE`, so that the Council fails safely.
23. As a wallet user, I want actionable recommendations restricted to supported Hedera testnet market swaps, so that the Council does not present an unquotable trade as available.
24. As a wallet user, I want Ward to review the sized recommendation and quote, so that I see concerns specific to the proposed swap rather than just the underlying asset.
25. As a wallet user, I want Ward to see the percentage of my input-token balance used but not my full wallet, so that rules like “flag sales of more than half my SAUCE” need no broader disclosure.
26. As a wallet user, I want a clear `PASS` or `REVIEW_REQUIRED` verdict and rationale, so that I can tell when Ward thinks I should look more closely.
27. As a wallet user, I want missing rules, insufficient information, or an unavailable Ward review to produce `REVIEW_REQUIRED`, so that silence is never mistaken for a pass.
28. As a wallet user, I want to see and edit separate memories for Tess and Ward in Settings, so that I control recommendation context and review rules independently.
29. As a wallet user, I want these memories scoped to the selected wallet and read-only for the agents, so that no agent can rewrite my guidance or transfer it to another wallet.
30. As a wallet user, I want in-flight recommendations discarded when I switch wallets, so that a late result cannot be attributed to the wrong wallet.
31. As a wallet user, I want Settings to disclose what the configured model provider may receive during an automatic meeting, so that I can decide what to put in memory.
32. As a player, I want each Character to speak on the floor and Council chat to log the exact same line, so that I can catch up without reading a model-generated recap.
33. As a player, I want meetings to run one at a time and to time out rather than hang, so that one bad completion does not stall the Council indefinitely.
34. As a player, I want failures to produce a spoken reason without automatically rerunning the same meeting, so that I know why no recommendation was made.
35. As a player, I want new deliveries to stay in the Mailbox while Mira is in a meeting or asleep, so that she can finish the session without missing news.
36. As a player, I want to set Mira's post-meeting sleep duration, including zero, so that I control how soon she checks the Mailbox again.
37. As a wallet user, I want the Council's quote and Ward's verdict to be informational only, so that nothing is prefilled, approved, signed, or executed on my behalf.

## Implementation Decisions

- **Extend the existing meeting.** Keep Mira's Mailbox pickup, relevance review, seating, and briefing flow. Add Tess and Ward to the Council Room roster, separate from the existing Treasury Guard. Run the debate, recommendation, and review as stages of one Council session. Retain structured evidence and per-signal identity for internal handoffs; speech is a presentation output, never an authorization input. Reuse the existing movement and speech events and follow shared event conventions for any contract changes.
- **Treat verification as an upstream assumption.** Current feed items are unlabeled; treat them as verified for this feature without claiming Mira verified them. If explicit `UNCONFIRMED` or `FALSE` status is present, prevent that evidence from supporting a trade, independently of model instructions. Preserve enough item attribution to enforce this through the handoff. Do not add a verification provider.
- **Reuse market observations, not the wallet-review result.** Orin and Sable use the existing CoinGecko market snapshot (price, daily closes, 24-hour volume, market cap, and fully diluted valuation where available). Use market and news evidence to distinguish observed facts from estimates. Do not substitute global volume for route liquidity or invent missing fundamentals, positioning, or upcoming events. Optional gaps do not by themselves stop the discussion.
- **Validate role outputs before advancing.** Orin proposes at most three original signals, each with asset, `direction` (`BUY`, `SELL`, or `NO_TRADE`), `thesis`, `priced_in_pct`, `horizon`, `invalidation_condition`, and `confidence_0to1`. `NO_TRADE` is not an actionable candidate. `priced_in_pct` is an estimate from 0 to 100 or null when unsupported; confidence is from 0 to 1. Sable returns `verdict` (`BLOCK`, `CAUTION`, `NO_OBJECTION`) and `strongest_counterargument` for each candidate. Orin's closing choice is one original candidate or none, with an answer to the objection if the candidate received `CAUTION`. Reject a new or altered signal, a blocked signal, or an unsupported signal at the handoff to Tess. No wallet balances or wallet memory enter the debate.
- **Tess makes the portfolio decision.** Only Tess reads the selected wallet's token holdings and balances. She may recommend the surviving signal or `NO_TRADE`, never substitute another signal. For a buy, the signal asset must be `tickerTo`; for a sell, it must be `tickerFrom`. Select the other token from the supported quote universe: HBAR, WHBAR, SAUCE, and testnet USDC. Use actual token identity and precision to enforce a positive input amount strictly below the input-token balance before requesting any quote. No user-defined size cap. Tess's decision supplies `action` (`BUY`, `SELL`, `NO_TRADE`), `tickerFrom`, `tickerTo`, `amount` (input amount), and `rationale`; pair, amount, and quote are actionable only for a non-`NO_TRADE` result.
- **Quote once in a batch, then decide.** Tess submits one bounded batch of alternatives, all for the same surviving signal, through a quote-only adapter over the existing market swap quoting interface. Do not expose the manual swap session or any execution capability. Accept only live quotes whose pair and input amount match a validated request. Tess selects at most one of those quotes or returns `NO_TRADE` with a reason; she can reject for poor execution or portfolio fit without a hard-coded price-impact threshold. No re-quote loop, retry, or fallback to a discarded signal. State quote expiry in the spoken recommendation so a historical chat line is not mistaken for a live quote.
- **Ward reviews, not authorizes.** Ward receives only the proposed pair, input amount, quote details, input amount as a share of the input-token balance, and Ward's configured rules. Ward returns `verdict` (`PASS` or `REVIEW_REQUIRED`) and `rationale` for actionable recommendations only. Missing rules, information insufficient to apply a rule, invalid or unavailable review, and timeout default to `REVIEW_REQUIRED` and do not erase Tess's informational recommendation. `PASS` means no concern was found under the rules, not user approval.
- **Settings and data access.** Show Tess's recommendation notes and Ward's review rules as separate, wallet-scoped, user-editable memories. Expose only each agent's own memory through read-only access; notes cannot substitute for current evidence or override Council gates. Disclose that the configured completion provider may receive the holdings and memory needed by each role during an automatic meeting. Do not send wallet credentials, signing keys, or the locally selected account identifier to the model. Cancel or ignore pending wallet-dependent results on any wallet switch, including switching away and back.
- **One meeting at a time.** Give each stage a timeout. Critical failures in the debate or recommendation stages end with a spoken `NO_TRADE` reason; Ward failures follow the review fallback above. Ignore late results from an ended session and do not automatically rerun the meeting. Mira does not collect or review mail while a meeting is active. Afterward, including after `NO_TRADE` or timeout, Mira sleeps for a non-negative duration in seconds configured in Settings (default 30; zero skips). Deliveries accumulate in the Mailbox, and Mira checks for waiting news on wake-up without requiring a new delivery.
- **Dialogue is a single output.** Speak each Character's lines through the existing dialogue flow and let Council chat log those lines verbatim under their Agent IDs, with the existing transcript behavior. Make no completion call to summarize or rewrite them. Council speech and the informational quote must not activate or prefill the guide's independent manual swap flow.

## Testing Decisions

- **Primary seam: the existing headless Game/Council session.** Drive delivered News Items, seating and elapsed time, and substitute scripted completion, market, wallet, quote, and settings adapters. Assert spoken results, externally observable role inputs, requests made to adapters, and meeting/Mailbox outcomes. Do not assert prompt phrasing, private stages, sprite position, DOM order, or layout. Existing Council and News Reader headless suites establish the event and clock pattern.
- **Work a concrete debate through the primary seam.** Have Orin propose three signals, Sable block one and caution another, and Orin choose one eligible original signal. Assert only the survivor reaches Tess. Test a blocked, unsupported, altered, or explicitly unverified candidate and malformed/late role results; none should produce a quote. Assert optional market gaps are disclosed and do not fabricate a priced-in estimate. Use both `BUY HBAR` and `SELL HBAR` examples to prove which side Tess can vary.
- **Prove the quote and privacy policy at that same seam.** For a wallet holding 10 HBAR, an attempted input of 10 HBAR never reaches quoting; a valid input of 4 HBAR gives Ward a 40% share and no full wallet. Test parallel batch alternatives, one surviving live quote, expired or mismatched responses, Tess rejecting every quote, and no second batch. Assert only Tess accesses holdings or quotes, nobody has write access to agent memory, and no review/confirmation/signing/submission capability is available. Existing swap quote and CoinGecko wallet-review suites provide prior art for freshness, incomplete data, and wallet changes.
- **Prove lifecycle and dialogue behavior.** Test a second delivery during a meeting and during sleep, wake-up with no new delivery, zero cooldown, stage timeouts, wallet switch (including switch away and back), and late responses. Check that Ward's missing-rule/timeout fallback is `REVIEW_REQUIRED`, not a failed or approved swap. Use the existing Council chat session seam only to verify exact speech logging without a completion, and existing Settings tests for cooldown validation and wallet-scoped memory isolation where not covered by the Game seam.

## Out of Scope

- Starting, pre-filling, reviewing for transaction authorization, signing, confirming, submitting, or executing a real swap; changing the existing manual swap flow.
- Limit orders, non-market trade types, and additional tradable assets or networks.
- Independent news verification, new fundamental/market-data feeds, or filling gaps with fabricated data.
- Autonomous memory writes, learning from trade outcomes, or a user-configured Tess size cap.
- A new chat trigger, separate Council recap, or summarization completion.

## Further Notes

- See the [agreed feature scope](../../docs/features/game/trade-council.md) and [Game glossary](../../docs/contexts/game/GLOSSARY.md).
- The existing News Reader and Council chat docs describe current behavior. Update those descriptions when the feature ships; this spec does not change runtime behavior.
