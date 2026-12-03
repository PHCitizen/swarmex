# 03: Watch a scripted council conversation

**What to build:** Extend **Run Demo** so the Characters gather for council, hold a scripted conversation in speech bubbles, and remain seated after the one-shot scenario ends.

**Blocked by:** 02 — Run the demo and watch the Characters gather for council.

**Status:** ready-for-agent

- [ ] The typed game event contract includes `character:speak` with an Agent ID and text. Only the Character backed by that Agent shows the line.
- [ ] A Character finishes walking before handling queued speech, and clears its current bubble before starting its next queued line. Different Characters can speak simultaneously.
- [ ] One dedicated scenario file exports a typed array with one entry per line and a Biome format ignore scoped to the array.
- [ ] Demo-only `sleep` entries delay subsequent sends without reaching feed subscribers. An authored sleep gives Characters time to reach their chairs; the runner does not wait for arrivals or speech completion. Removing a sleep lets adjacent events send without that delay.
- [ ] Tests through the shared feed cover Agent targeting, ordering within a Character queue, overlapping speech across Characters, and sleep behavior.
- [ ] Verify through the event seam that further attempts to run the demo do not start another scenario: the Characters stay seated, speech clears, and no new scripted events are sent. Use a browser reviewer only to confirm visible speech bubbles and the absence of replay or reset controls.
