# 01: Give Mira an independent News Reader Office

**What to build:** Mira lives and works independently of the regular Character roster. The upper-right construction room becomes her office, with a desk and bed. She sleeps there when completion is unconfigured and wakes when it becomes available.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Mira remains visible and can receive and finish her own queued movement tasks, but is not on the regular Character roster. Orin and Sable retain their desks and Council seats.
- [ ] The office replaces the upper-right construction room, contains a desk and bed, and is reachable from the Mailbox and Council Room.
- [ ] Mira sleeps at the office bed when no completion provider is configured, even if a completion adapter exists. Configuring a provider wakes her without requiring a news delivery.
- [ ] Game-level tests exercise independent movement and the transition from sleeping to awake using observable state, not rendering assertions.

Parent: [Mira, the News Reader](../spec.md).
