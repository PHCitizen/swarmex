# 07: Add Ward’s risk review

**What to build:** Add Ward as a visible Risk Reviewer who speaks a verdict on Tess’s actionable recommendation, independently of the Treasury Guard.

**Blocked by:** 04: Turn the surviving signal into an informational quote

**Status:** resolved

- [x] Settings shows a separate, wallet-scoped memory for Ward that only the user can edit and discloses its use by the configured model provider.
- [x] Ward reviews only an actionable, quoted recommendation. Inputs are Ward’s own rules, pair, input amount, quote details, and share of the input-token balance used, not full holdings.
- [x] Ward speaks PASS or REVIEW_REQUIRED with a rationale. Missing rules, missing information, an invalid or failed review, or timeout yields REVIEW_REQUIRED and leaves Tess’s quote informational.
- [x] Chat logs Ward’s exact speech. PASS means no concern found under the rules and never authorizes a transaction.
- [x] Headless tests verify scoped inputs using a worked balance-share example, absence of review on NO_TRADE, the failure fallback, and lack of transaction capabilities.

Spec: [Trade Council](../spec.md).

## Answer

Ward joins the Council as the visible Risk Reviewer, separate from the Treasury Guard. After Tess speaks an informational quote, Ward reviews a scoped summary and their own wallet-specific rules. Council chat records the verdict verbatim. The wallet binding lasts across both turns; a switch discards late results without changing the historical quote or manual swap state. See [Trade Council](../../../docs/features/game/trade-council.md).
