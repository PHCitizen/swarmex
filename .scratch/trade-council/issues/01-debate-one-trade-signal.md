# 01: Debate one trade signal

**What to build:** Extend Mira’s existing briefing into a visible Council debate: Orin presents one news-driven signal, Sable challenges it, and the meeting ends with a spoken outcome without touching the wallet or swap flow.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Unlabeled news is trusted under the upstream assumption; explicitly UNCONFIRMED or FALSE items cannot support a signal. Mira still selects relevance and does not verify news.
- [ ] Orin uses the existing CoinGecko market snapshot, not the wallet review’s verdict, and supplies asset, direction, thesis, priced-in estimate or null, horizon, invalidation condition, and confidence. Missing optional evidence is named, not invented.
- [ ] Sable returns BLOCK, CAUTION, or NO_OBJECTION with the strongest counterargument, considering pricing, asset identity, second-order effects, liquidity, upcoming events, and crowding. Neither role receives wallet data or memory.
- [ ] Council chat logs Mira, Orin, and Sable’s exact spoken lines without a recap completion. No wallet or quote capability is available.
- [ ] Headless tests cover the debate, the news eligibility gate, unusable evidence, and a failed or timed-out role ending with a spoken NO_TRADE reason and ignoring late output.

Spec: [Trade Council](../spec.md).
