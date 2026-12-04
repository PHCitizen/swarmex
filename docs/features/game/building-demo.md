# Building demo

The first release is a frontend-only, top-down pixel game. It uses synthetic events and does not run a backend or live agents.

The canvas fills the viewport. The camera starts with the entire floor centered and fitted without stretching it, leaving any extra space inside the canvas. The driveway continues to the top and bottom edges, and the dashed line above the building runs from the left edge to the driveway.

Pan and zoom move only the scene inside the canvas; the canvas frame, page background, and controls stay put. Scroll over the floor to zoom around the pointer. Drag the floor with a mouse or one finger to pan. With the floor focused, use the arrow keys to pan, **+** and **−** to zoom around the center, or **0** to restore the fitted view without resetting the demo.

In development, the **Debugger** button at the top-left opens a floating panel over the floor. It contains **Controls** (**Run Demo** and **Show obstacles**), **Events** triggers, and a live **Event Log**. Production builds omit the debugger.

## Building layout

- The building has one floor.
- The Council Room is at the top-left, with a round table and one chair per character.
- The Treasury is at the bottom-left. Gold bars are visible in the cutaway Vault on the left. Its closed wheel-lock door separates the bullion from three Frontdesk tables arranged vertically on the right, displaying BTC, ETH, and HBAR coins.
- Two visible but inaccessible rooms under construction occupy the middle/right of the floor, each marked by a numbered construction safety poster. A one-lane driveway runs along the right edge, and the single building entrance is at the upper-right.

## Events and behavior

- Characters share one incoming event feed. Each character responds to events for its backing agent; building-wide events can affect all characters.
- Three characters start at their Treasury desks. **Run Demo** emits `council:start`. The council handler looks up the roster and sends each character a `character:move` with its assigned chair's floor coordinates. Each Character follows a route planned against the fixed floor to its assigned chair through the doors and corridor, avoiding walls, furniture, and closed-off areas. If no path exists, the character stays put. Characters do not block one another. The dialogue script delays the first lines by six seconds; it does not wait for an arrival signal.
- Every accepted `character:move` carries a `moveId`. After the Character reaches the requested destination and updates its state, it emits one `character:move-succeeded` for the addressed Agent with the final coordinates and whether it sat. An invalid or unreachable destination emits `character:move-failed` with the same `moveId` instead of reporting arrival.
- When a completion instance is injected, a council start also selects one Character with the injected random source. That Character waits for its own seating acknowledgment, or proceeds immediately if already seated, requests one short joke through its Agent session, and speaks the result. A matching move failure or rejected request adds no line, and scripted dialogue is unchanged.
- In the debugger, **Council Start** sends Characters to their chairs without starting the scripted dialogue. **Character Speak** sends a line to the selected Character. **Character Move** lets you select a Character, enter whole-number floor coordinates, and optionally have the Character sit on arrival. Blocked or unreachable destinations leave the Character in place and emit a failure acknowledgment. The Event Log shows the latest 50 events, newest first, including manual, scripted, and council-triggered moves and their acknowledgments. Clearing the log does not change the game.
- **Show obstacles** toggles a red overlay on the floor. Red marks where a character's ground position cannot go, including room for the full width of the character sprite beside walls and furniture. The toggle is off by default and does not change movement.
- An agent-targeted `character:speak` event carries an agent ID and text. The matching character displays the line in a speech bubble. Each character finishes its current action before starting the next; different characters can speak at the same time if their lines are sent without a delay.
- Hovering over a Character shows only their name. Moving away hides it. Clicking a Character does not open an inspection panel or issue a game command.
- The demo runs once per app session. After the last line, the speech bubbles clear, the Characters stay seated, and the game produces no further scripted activity. There is no replay or reset control.
- The eventual backend will drive the characters through this same single-feed architecture over one WebSocket connection. For the demo, the feed is synthetic.
