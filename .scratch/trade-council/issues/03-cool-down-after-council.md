# 03: Give Mira a post-meeting cooldown

**What to build:** Keep meetings serial and let the user control how long Mira sleeps before checking for new mail.

**Blocked by:** 01: Debate one trade signal

**Status:** ready-for-agent

- [ ] Mira neither collects nor reads mail during an active meeting. New deliveries remain in the Mailbox throughout the meeting and cooldown.
- [ ] Settings exposes a non-negative sleep duration in seconds: 30 by default; 0 skips the cooldown.
- [ ] Apply cooldown after meetings including NO_TRADE and timeouts, then check the Mailbox on wake-up without waiting for another delivery.
- [ ] Do not automatically rerun the failed meeting. Headless tests cover queued mail, timed wake-up, zero cooldown, and no overlapping meetings.

Spec: [Trade Council](../spec.md).
