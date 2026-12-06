# 02: Narrow up to three signals to one

**What to build:** Let Orin and Sable debate a small shortlist, then hand off one eligible trade signal at most.

**Blocked by:** 01: Debate one trade signal

**Status:** ready-for-agent

- [ ] Orin proposes at most three original asset-and-direction signals, not swap pairs. Sable reviews each candidate separately.
- [ ] Orin makes one closing selection or declines all candidates. BLOCK disqualifies a candidate; CAUTION requires a response to the objection.
- [ ] An unsupported, altered, newly introduced, blocked, or ineligible signal cannot reach the handoff. Unsupported assets may still be discussed.
- [ ] Orin speaks the closing choice or NO_TRADE reason. Headless tests prove at most one original candidate survives and no eligible candidate can be fabricated from malformed outputs.

Spec: [Trade Council](../spec.md).
