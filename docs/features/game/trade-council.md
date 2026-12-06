# Trade Council

Status: agreed scope; not implemented.

The Trade Council extends [Mira’s existing Council briefing](news-reader.md). Mira receives news that is assumed to have been verified upstream; she selects relevant items rather than verifying them herself. After her briefing, Orin presents a thesis, Sable challenges it, Tess makes a recommendation, and Ward reviews any actionable recommendation. All five participate as visible Characters. See the [Game glossary](../../contexts/game/GLOSSARY.md) for their roles.

Unlabeled news is trusted under the upstream verification assumption; news explicitly marked `UNCONFIRMED` or `FALSE` cannot support a trade recommendation. Orin and Sable use the same market snapshot as the [CoinGecko wallet review](../coingecko-agent.md), not its verdict. Their completions receive spot metrics and indicators computed from completed UTC daily closes: 1-, 7-, and 30-day returns, 50- and 200-day moving averages, RSI(14), and the 14-day mean absolute daily move. The raw close series stays out of the prompts. Unavailable indicators are reported as `null`; optional gaps do not stop the debate. Orin reports `priced_in_pct: null` if the evidence does not support an estimate.

Orin proposes at most three trade signals per session. Each names one asset and a `BUY` or `SELL` direction, not a swap pair. Orin and Sable debate the signals without wallet data. Sable gives a verdict on each signal, then Orin selects at most one of the original signals for Tess. `BLOCK` disqualifies a signal; `CAUTION` can survive only if Orin addresses the objection. Unsupported signals can be discussed but cannot reach Tess for quoting.

The recommendation defaults to `NO_TRADE`. Tess alone reads the selected Hedera testnet wallet’s token holdings and balances. She picks the counterpart token without changing the selected signal’s asset or direction. For `BUY HBAR`, HBAR must be the output token; for `SELL HBAR`, it must be the input token. Tess chooses a positive input amount strictly below the wallet’s balance of the input token, without a user-configured cap, and alone can request an informational market swap quote. Tess submits one batch of quote requests for that one signal, then selects at most one returned quote as the recommendation. She does not re-quote, loop, or fall back to a discarded signal. A usable quote must be live and match the requested pair and amount. There is no fixed price-impact threshold in v1: Tess may reject a quote for poor execution or portfolio fit and explains her choice. Unusable market data, unreadable wallet balances, or no usable quote results in `NO_TRADE`.

The supported swap assets are HBAR, WHBAR, SAUCE, and testnet USDC. The Council can discuss other assets but cannot recommend swaps it cannot quote. Limit orders are out of scope.

Tess and Ward each have separate, wallet-scoped memory shown in Settings for the selected wallet. Only the user can edit it; both Characters have read-only access to their own memory. A wallet switch discards the pending recommendation. Tess uses hers as context for recommendations, not as current evidence or a way around Council rules. Ward uses theirs as review rules.

Settings disclose that automated Council meetings may send the holdings and memory needed by each role to the configured model provider. Ward receives the proposed pair, input amount, quote details, and share of the input-token balance used, not the full wallet.

Ward reviews Tess’s actionable recommendation after a quote is available and returns `{ verdict: PASS | REVIEW_REQUIRED, rationale }`. `PASS` means no concern was found under the configured rules, not that the user approved a swap. `REVIEW_REQUIRED` shows the reason next to the recommendation and quote. If Ward has no configured rules, lacks the information needed to evaluate a rule, or cannot finish the review, the result is `REVIEW_REQUIRED`.

The Characters speak on the floor, and Council chat logs those same lines verbatim. No extra completion summarizes or rewrites the dialogue.

Meetings run one at a time, and each stage has a timeout. If Orin, Sable, or Tess cannot finish, the meeting ends with `NO_TRADE` and a spoken reason. Ward’s timeout instead yields `REVIEW_REQUIRED`. The Council does not automatically rerun a failed meeting.

Mira does not pick up or read news during a meeting. Afterward she sleeps for the number of seconds configured in Settings, including after meetings that end in `NO_TRADE` or time out. The default is 30 seconds; `0` skips the cooldown. News delivered during the meeting or while she sleeps waits in the Mailbox; when she wakes, she can collect it without requiring another delivery.

The recommendation does not start or pre-fill a swap. The Council has no transaction review, confirmation, signing, or submission capability. The existing [manual swap flow](../council-chat.md) remains separate.
