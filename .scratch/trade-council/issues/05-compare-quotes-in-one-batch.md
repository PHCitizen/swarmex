# 05: Compare quotes in one batch

**What to build:** Let Tess compare multiple ways to satisfy the same signal and speak one final quoted recommendation at most.

**Blocked by:** 04: Turn the surviving signal into an informational quote

**Status:** ready-for-agent

- [ ] Submit the bounded set of validated alternatives in a single batch, preserving the surviving signal’s asset and direction and checking each input amount against its balance.
- [ ] Tess selects at most one returned live quote that matches its request. She may reject all candidates for poor execution or portfolio fit and explains her choice; there is no fixed price-impact threshold.
- [ ] If none is acceptable, Tess says NO_TRADE. No second batch, quote loop, or fallback to a discarded signal.
- [ ] Headless tests cover a mixed batch with one selectable quote, a batch with no usable quote, and rejection of otherwise valid quotes. The final quote remains informational.

Spec: [Trade Council](../spec.md).
