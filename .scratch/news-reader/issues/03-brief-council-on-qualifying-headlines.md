# 03: Brief the Council on qualifying headlines

**What to build:** When Mira identifies materially significant headlines, she gathers Orin and Sable, sits with them, and briefs the Council for five seconds. The scripted Council demo and joke are removed.

**Blocked by:** 02 — Collect and review a Mailbox batch.

**Status:** ready-for-agent

- [ ] A qualifying review emits one `council:start` with a required `headlines` string containing the qualifying headlines and why they matter. Shared event validation and affected producers and consumers agree on the contract.
- [ ] The scripted demo and joke no longer run. Orin and Sable go to their existing seats; Mira takes her own seat without rejoining the regular roster.
- [ ] The briefing starts only once all three are seated for this gathering. Mira displays the headlines for five seconds, measured from when the briefing becomes visible, then emits `council:end`. There is no generated discussion or automatic return-to-desk trip.
- [ ] Mira does not resume her queue before the Council ends. A successful review with no qualifying news continues to release the task without starting a Council.
- [ ] A failed seating move or failure to seat everyone within 30 seconds of Council start ends the Council without a briefing, returns the original batch ahead of newer unread items, and releases Mira's queue. A later delivery or wake-up can trigger a retry; there is no immediate retry.
- [ ] Game-level tests verify the briefing payload, seating gate, five-second interval, queue release, and batch recovery after failed or timed-out seating.

Parent: [Mira, the News Reader](../spec.md).
