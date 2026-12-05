# 02: Collect and review a Mailbox batch

**What to build:** Mira collects delivered news in batches, returns to her office to review it, and resumes her queue quietly when nothing qualifies. A failed review leaves the original news available for later instead of losing it.

**Blocked by:** 01 — Give Mira an independent News Reader Office.

**Status:** ready-for-agent

- [ ] On Delivery Vehicle arrival, the News District appends the News Item to the Mailbox before publishing `news:delivered`. Mira does not subscribe to the live news feed or start a pickup for an item in transit.
- [ ] `news:delivered` is the pickup task; there is no separate pickup event. Mira leaves deliveries unread while asleep, checks the Mailbox when she wakes, and skips an empty pickup without walking.
- [ ] A nonempty pickup starts a fresh three-second debounce and a walk. While collecting, a temporary delivery subscription resets the timer without adding pickup tasks. Mira removes the subscription and takes all unread items in one operation only after both arrival and the quiet period.
- [ ] Mira reaches her office before requesting a tool-free completion and stays there while it is pending. The review treats source names and headlines as data, summarizes the batch, and conservatively identifies headlines with a concrete, plausible material effect on crypto trading.
- [ ] A valid result distinguishes qualifying headlines from a successful review with nothing qualifying. A no-impact result releases Mira's task without calling a Council. Council handling of qualifying results belongs to ticket 03.
- [ ] Unrelated moves wait through the pickup and pending review. Later deliveries remain available for the next batch, not the pending completion.
- [ ] On failed or invalid completion, the original batch returns ahead of newer unread items. Mira releases the task without emitting Council events or immediately retrying; a later delivery or wake-up makes the news eligible again.
- [ ] Game-level tests drive real deliveries and game time with a stubbed completion and cover wake-up backlog, debounce, stale pickups, review inputs, moves waiting, and failure recovery.

Parent: [Mira, the News Reader](../spec.md).
