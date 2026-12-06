# 03: Confirm Ward-reviewed swaps manually in chat

**What to build:** Let users review and confirm an actionable Council swap in chat without recreating Tess’s recommendation. Keep Ward’s verdict distinct from the status of the swap.

**Blocked by:** [01: Keep multiple chat swaps without replacing a quote](01-keep-multiple-chat-swaps.md), [02: Show Ward’s verdict on a fresh quote](02-show-ward-verdict-on-fresh-quote.md).

**Status:** ready-for-agent

- [ ] A live Ward-reviewed quote enters chat as its own swap entry for `PASS` or `REVIEW_REQUIRED`, with the verdict, rationale, and **Manual confirmation required**. A live matching quote from a fallback review can also be confirmed manually. Neither verdict submits without a click in this slice.
- [ ] `REJECT` remains visible in dialogue and leaves existing swap entries unchanged. A missing, expired, or wallet-invalidated quote has no enabled confirmation. Do not refresh a Council quote under an old verdict.
- [ ] Confirming uses the exact quote Ward saw and the existing signing and transaction flow. Adding a Council entry does not replace or disturb a manual quote the user is reviewing.
- [ ] Headless Council-to-swap tests prove both manual paths, no entry for rejection, no action for an unusable quote, and correct handoff and confirmation with a pre-existing manual entry.
