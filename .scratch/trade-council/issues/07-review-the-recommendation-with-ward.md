# 07: Add Ward’s risk review

**What to build:** Add Ward as a visible Risk Reviewer who speaks a verdict on Tess’s actionable recommendation, independently of the Treasury Guard.

**Blocked by:** 04: Turn the surviving signal into an informational quote

**Status:** ready-for-agent

- [ ] Settings shows a separate, wallet-scoped memory for Ward that only the user can edit and discloses its use by the configured model provider.
- [ ] Ward reviews only an actionable, quoted recommendation. Inputs are Ward’s own rules, pair, input amount, quote details, and share of the input-token balance used, not full holdings.
- [ ] Ward speaks PASS or REVIEW_REQUIRED with a rationale. Missing rules, missing information, an invalid or failed review, or timeout yields REVIEW_REQUIRED and leaves Tess’s quote informational.
- [ ] Chat logs Ward’s exact speech. PASS means no concern found under the rules and never authorizes a transaction.
- [ ] Headless tests verify scoped inputs using a worked balance-share example, absence of review on NO_TRADE, the failure fallback, and lack of transaction capabilities.

Spec: [Trade Council](../spec.md).
