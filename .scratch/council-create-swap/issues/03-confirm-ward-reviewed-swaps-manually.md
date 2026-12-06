# 03: Confirm Ward-reviewed swaps manually in chat

**What to build:** Let users review and confirm an actionable Council swap in chat without recreating Tess’s recommendation. Keep Ward’s verdict distinct from the status of the swap.

**Blocked by:** [01: Keep multiple chat swaps without replacing a quote](01-keep-multiple-chat-swaps.md), [02: Show Ward’s verdict on a fresh quote](02-show-ward-verdict-on-fresh-quote.md).

**Status:** resolved

- [x] A live Ward-reviewed quote enters chat as its own swap entry for `PASS` or `REVIEW_REQUIRED`, with the verdict, rationale, and **Manual confirmation required**. A live matching quote from a fallback review can also be confirmed manually. Neither verdict submits without a click in this slice.
- [x] `REJECT` remains visible in dialogue and leaves existing swap entries unchanged. A missing, expired, or wallet-invalidated quote has no enabled confirmation. Do not refresh a Council quote under an old verdict.
- [x] Confirming uses the exact quote Ward saw and the existing signing and transaction flow. Adding a Council entry does not replace or disturb a manual quote the user is reviewing.
- [x] Headless Council-to-swap tests prove both manual paths, no entry for rejection, no action for an unusable quote, and correct handoff and confirmation with a pre-existing manual entry.

## Answer

Added `reviewRecommendationWithOutcome` in `apps/web/src/game/council/risk-review.ts` and `onWardReview` across `Council`, `Game`, and `apps/web/src/main.tsx` so `PASS`, explicit `REVIEW_REQUIRED`, and fallback `REVIEW_REQUIRED` (invalid output, insufficient info, or timeout when a live matching fresh quote already exists) hand Ward's exact fresh quote, verdict, rationale, and reviewed `accountId` to `SwapEntries.addWardReview` without touching `REJECT` or unusable quotes. `SwapQuoteSession.seedQuote` and `SwapSession` (`reviewed` option) keep Council quotes non-refreshing, enforce expiry and permanent wallet-switch invalidation, and execute the exact quote through the existing signing/transaction flow without disturbing existing manual swap selections or confirmations. `presentChatSwap` (`apps/web/src/chat/swap/chat-swap-view.ts`) and `ChatSwapPanel` display Ward's verdict and rationale separately from swap status (`Manual confirmation required`).
