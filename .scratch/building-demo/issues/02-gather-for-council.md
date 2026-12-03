# 02: Run the demo and watch the Characters gather for council

**What to build:** Press **Run Demo** to send one cue that makes all three Characters walk from the Treasury to their assigned chairs in the Council Room.

**Blocked by:** 01 — Open the building and see the Characters at the Frontdesk.

**Status:** ready-for-agent

- [ ] The parent creates and injects one synthetic event feed. It starts the feed only after the scene is ready and consumers are subscribed; readiness alone does not run the demo. No singleton or per-Character connection is used.
- [ ] **Run Demo** sends one typed broadcast `council:start` through the shared feed. The feed validates it once before fan-out. The event contract has a single public entry point.
- [ ] All three Characters follow predefined routes in parallel through doors and the corridor to their assigned chairs, without crossing walls or entering rooms under construction.
- [ ] The cue remains the active action for each Character until that Character arrives; each Character owns its state and queue.
- [ ] Through the injected-feed seam, verify broadcast delivery, receipt of the first event after startup, and teardown that stops the feed and destroys the game. In a browser, verify the visible route and seating.
