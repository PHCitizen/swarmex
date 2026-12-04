# 01: Acknowledge Character moves

Type: task

**What to build:** Let game extensions distinguish actual arrival from an invalid or unreachable move without relying on a timer.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] A Character emits one success acknowledgment after reaching the requested destination and updating its state. The acknowledgment identifies the move and Agent, final coordinates, and whether the Character sat.
- [x] An accepted move to an invalid or unreachable destination emits a correlated error acknowledgment instead of silently dropping the move or reporting arrival.
- [x] Register both outcomes in the shared TypeBox event contract. Preserve the Character's existing movement and speech queue behavior.
- [x] Verify success, error, and correlation through the game session and its event feed, without Phaser or a browser.

## Answer

`character:move` now carries a required `moveId`. Each Character emits exactly one correlated outcome for every accepted move:

- `character:move-succeeded` after arrival and the state update, with `moveId`, `agentId`, final `x`/`y`, and `sat`.
- `character:move-failed` when the route is invalid or unreachable, with the same `moveId` and `agentId`.

Both outcomes live in `packages/events/src/events/character-actions.ts`. The council planner and debugger generate move IDs; the Character still owns movement and speech queuing. `apps/web/tests/move-acknowledgment.spec.ts` covers success, failure, queued-move correlation, and council seating correlation through `mountDemo` and `SyntheticEventFeed`.
