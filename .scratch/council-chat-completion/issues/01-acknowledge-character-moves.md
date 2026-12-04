# 01: Acknowledge Character moves

Type: task

**What to build:** Let game extensions distinguish actual arrival from an invalid or unreachable move without relying on a timer.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] A Character emits one success acknowledgment after reaching the requested destination and updating its state. The acknowledgment identifies the move and Agent, final coordinates, and whether the Character sat.
- [ ] An accepted move to an invalid or unreachable destination emits a correlated error acknowledgment instead of silently dropping the move or reporting arrival.
- [ ] Register both outcomes in the shared TypeBox event contract. Preserve the Character's existing movement and speech queue behavior.
- [ ] Verify success, error, and correlation through the game session and its event feed, without Phaser or a browser.
