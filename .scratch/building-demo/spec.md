# Agentic Market — Building demo

Status: ready-for-agent

## Problem Statement

A spectator needs a way to see how Agents will drive Characters in Agentic Market before the backend or live Agents exist. The repo has domain and design docs, but no runnable frontend. The first demo should show both a building-wide action and Agent-specific dialogue without requiring a live connection or giving the spectator control of the Characters.

## Solution

Build a frontend-only, top-down pixel game set on one floor. The spectator sees three Characters at the Frontdesk and can hover over them to learn their names. **Run Demo** sends them to the Council Room and shows a scripted conversation in speech bubbles. The synthetic scenario uses the same single-feed interface that a future WebSocket wrapper will provide. At the end, the Characters remain seated and the demo does not restart.

## User Stories

1. As a spectator, I want to open the demo without a backend, so that I can see the game before live Agents are available.
2. As a spectator, I want a top-down pixel view of a single floor, so that I can see how the rooms connect.
3. As a spectator, I want the Treasury at bottom-left and the Council Room at top-left, so that I can distinguish the two main rooms.
4. As a spectator, I want to see gold bars behind the Vault door, so that I understand where the Treasury keeps its gold.
5. As a spectator, I want to see a Frontdesk table for each Character outside the Vault but inside the Treasury, so that I can tell where each Character normally sits or stands.
6. As a spectator, I want to see a round table and a chair for each Character in the Council Room, so that it is clear where the discussion takes place.
7. As a spectator, I want to see the two inaccessible rooms under construction in the middle/right, so that I can distinguish unfinished rooms from places Characters can visit.
8. As a spectator, I want to see a one-lane driveway along the right edge and a single entrance at the upper-right, so that the building has a recognizable entrance.
9. As a spectator, I want to see three Characters at their Frontdesk tables before the demo starts, so that I can observe the initial state.
10. As a spectator, I want to see a Character's name on hover, so that I can identify them without clicking or taking control.
11. As a spectator, I want an explicit **Run Demo** action, so that I can start the scenario when ready.
12. As a spectator, I want all three Characters to head to council on one cue, so that I can see a broadcast affect the whole group.
13. As a spectator, I want Characters to walk through doors and the corridor to their assigned chairs, so that they move through the building rather than through walls.
14. As a spectator, I want a line to appear above the Character whose Agent it targets, so that I can tell who is speaking.
15. As a spectator, I want each Character to finish their current action before starting another, so that actions for the same Character do not cut each other off.
16. As a spectator, I want different Characters to be able to speak at the same time, so that one Character's activity does not block another's.
17. As a spectator, I want the Characters to stay seated after the last line, so that the scene stays visible without restarting or generating more scripted activity.
18. As a scenario author, I want a single typed list with one entry per line, so that I can read and edit the script at a glance.
19. As a scenario author, I want to insert a sleep between events, so that I can pace the discussion without making the game wait for an arrival or speech-completion signal.
20. As a scenario author, I want removing a sleep to let adjacent events send without an authored delay, so that I can demonstrate overlapping dialogue.
21. As a frontend maintainer, I want a single typed event contract, so that producers and consumers agree on which events can reach the game.
22. As a frontend maintainer, I want the parent to own and provide the feed, so that consumers do not depend on a singleton or open their own connections.
23. As a frontend maintainer, I want consumers subscribed before the feed starts, so that they do not miss the first event.
24. As a frontend maintainer, I want teardown to stop the feed and destroy the game, so that a remount does not leave the previous instance running.
25. As a frontend maintainer, I want shared game state and individual Character state to have distinct owners, so that I can work on behavior without coupling it to the renderer.
26. As a frontend maintainer, I want a synthetic source and a future WebSocket wrapper to satisfy the same consumer interface, so that adopting live events does not require changing Character behavior.
27. As a frontend maintainer, I want pinned workspace tooling and separate format, lint, and type checks, so that validation is repeatable.

## Implementation Decisions

- Start a pnpm workspace with one web app. Pin Node.js and pnpm. Use Vite, React, Phaser, and strict TypeScript 7. Use Biome for formatting and linting and TypeScript for type checking. Do not use Effect in the frontend or create a shared package without another consumer.
- Use small module interfaces that hide feed publication, Character queue processing, and fixed room routing. The plain TypeScript game module owns shared state, and each Character module owns its own state and FIFO queue. React hosts the UI and game lifecycle; Phaser renders and animates the scene. Neither owns game behavior.
- The application parent creates and injects one feed instance, initially inactive. Start it after the scene is ready and game consumers have subscribed. Feed startup allows delivery but does not trigger the scenario. On teardown, stop the feed and destroy the game. Consumers never create a connection or obtain the feed from a singleton.
- Validate incoming events once before fan-out. All game event types are exported or re-exported from `game-events.ts`. The initial contract is broadcast `council:start` and targeted `character:speak` with an Agent ID and text. Each Character accepts broadcasts and events targeted to its backing Agent.
- A Character processes the head of its queue until the corresponding action completes: arrival at its assigned chair for `council:start`, and bubble expiry for `character:speak`. Different Characters process their queues independently. Use predefined routes for the fixed map.
- Keep the scenario in one file exporting a typed array with one entry per line and a Biome formatter ignore scoped to that array. Entries are game events or demo-only `sleep` entries. The runner pauses on `sleep` before sending the next event; it never publishes `sleep` to the feed. It does not wait for game state or action completion. An authored sleep after the council cue gives Characters time to move before the first line.
- Run the scenario once per app session. Hover shows a Character's name only. No click inspection, replay, reset, or Character control.
- Implement the synthetic source now. The future WebSocket wrapper will use one connection per game client and expose the same shared feed interface.

## Testing Decisions

- Use the injected event feed at game startup as the primary integration seam: drive the running game with a controllable source and assert observable state or rendered behavior. Do not test private queues, scene internals, or individual animation frames.
- At that seam, verify the starting positions, broadcast movement to assigned chairs, Agent-targeted speech, FIFO ordering for two actions addressed to the same Character, and overlapping speech for two different Characters. Include a startup and teardown check through the parent lifecycle, including that a ready subscriber receives the first event and the previous feed stops on teardown.
- Exercise the actual demo runner through the same feed in plain TypeScript. Verify that `sleep` postpones publication, never reaches subscribers, and that removing it does not introduce a wait for Character state. Check that running the demo cannot start a second scenario.
- Use the [verification policy](../../docs/contexts/game/frontend-architecture.md#verification) for browser-only behavior. Prefer a reviewer walkthrough over automated UI tests or exact-pixel comparisons.
- Run Biome and TypeScript checks. There is no existing application test suite or prior test seam in the repo.

## Out of Scope

- Backend implementation, live PI-backed Agents, and a real WebSocket connection or adapter in the initial demo.
- Player movement or other Character controls, click inspection, replay, and reset.
- General-purpose pathfinding and access to the rooms under construction.
- Effect in the frontend, additional workspace apps, and speculative shared packages.

## Further Notes

- [Building demo behavior](../../docs/features/game/building-demo.md)
- [Frontend architecture](../../docs/contexts/game/frontend-architecture.md)
- [Game glossary](../../docs/contexts/game/GLOSSARY.md)
- This issue records the agreed design; publishing it does not start implementation.
