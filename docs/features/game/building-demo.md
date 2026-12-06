# Building demo

The first release is a top-down pixel game. Without a backend it uses synthetic events for Characters; when the API is running it also receives live News Items over a Server-Sent Events stream.

The canvas fills the viewport. The camera starts with the whole city fitted and centered without stretching it, so a laptop screen holds every district at once: the main building, Coin Park, the west farms and park, the News District, and the World of SWARMEX fairground. Only a thin padding ring is reachable by panning or zooming out. The driveway continues to the top and bottom edges.

Pan and zoom move only the scene inside the canvas; the canvas frame, page background, and controls stay put. Scroll over the floor to zoom around the pointer. Drag the floor with a mouse or one finger to pan. With the floor focused, use the arrow keys to pan, **+** and **−** to zoom around the center, or **0** to restore the fitted view without resetting the demo.

In development, the **Debugger** button at the top-left opens a floating panel over the floor. It contains **Controls** (**Run Demo** and **Show obstacles**), **Events** triggers, and a live **Event Log**. Production builds omit the debugger.

## Building layout

- The building has one floor.
- The Council Room is at the top-left, with a round table and one chair per character.
- The Treasury is at the bottom-left. Gold bars are visible in the cutaway Vault on the left. Its closed wheel-lock door separates the bullion from three Frontdesk tables arranged vertically on the right, displaying BTC, ETH, and HBAR coins.
- Two visible but inaccessible rooms under construction occupy the middle/right of the floor, each marked by a numbered construction safety poster. A one-lane driveway runs along the right edge, and the single building entrance is at the upper-right.

## News District

The [Swap Station](swap-delivery.md) is visible directly below the horizontal avenue. The first two future south-row news outlets sit below the station; existing north-row buildings retain their positions. The fitted world includes the main building, News District, and station.

- The district starts empty: only the main building, its driveway, and an avenue leading east exist.
- The first News Item from a News Source creates one labeled News Outlet Building on the next free plot. Later items reuse that building; another source adds another building beside it. Up to eight plots are laid out north and south of the avenue; the north row is claimed first, so providers stay above the avenue until it is full.
- Moonberry Post and Lantern Wire claim a pair of available plots when either first appears: Moonberry comes before Lantern regardless of event arrival order. The other plot stays reserved for its partner, so later events do not relocate buildings or vehicles. If fewer than two plots remain, ordinary free-plot allocation applies.
- Each building has a deterministic width, depth, palette, roof style, and provider sign derived from its display name, so it looks the same for the whole session and different from its neighbors.
- A new item spawns a Delivery Vehicle at that outlet's bay. It drives along the avenue to the main building's mailbox, pauses with a delivery pulse, then returns along the other lane to the exact bay where it started. Several vehicles can be in flight; departures are staggered so a first-poll batch does not stack them at the bay.
- The main building shows the latest delivered headline for a few seconds. Buildings persist until the page is refreshed, and refreshing starts an empty district again.
- The city is driven by live `news:item` events from `GET /api/news/events`; retries and duplicate articles do not produce a second building or delivery.

## Living city

The city stays busy on its own. A fixed pool of ambient pedestrians (20 by
default, capped at 24) walks an authored waypoint network that follows the
sidewalks, crossings, plazas, park promenades, and the World of SWARMEX
fairground. Ambient cars drive the avenue and driveway, brake for a walker on a
crossing, and keep their distance from each other.

- Walkers are created once from distinct spawn nodes, with randomized stencil,
  colours, speed, dwell time, and destination, and they keep that identity for
  the session.
- Routes are planned over the waypoint graph, so walkers stay on paved ground,
  face the direction they travel, and cross roads only on painted crossings.
  They stop at the curb before stepping off.
- On arrival they stand, or sit if the destination is a bench, before choosing a
  new weighted destination such as Coin Park, Crypto Plaza, the Token Garden,
  the Token Wheel, or the Coin Coaster.
- Personal space is handled by a cheap separation pass that stays inside the
  lane, so a crowded sidewalk cannot freeze a walker or push one onto a road.
- Nothing here changes the News District, delivery routes, Council, or News
  Reader behaviour.

At full zoom-out the map is built up rather than empty: backdrop city blocks fill
the reserved News District plots and the parcels between the park, the farms,
and the lanes, and the news layer paints over its own plot when an outlet
arrives.

The park, its attractions, the sidewalks, the signs, the traffic, the fairground,
and the backdrop blocks are documented in
[SWARMEX World of Fun](world-of-fun.md).

## Events and behavior

- Characters share one incoming event feed. Each character responds to events for its backing agent; building-wide events can affect all characters.
- Three characters start at their Treasury desks. **Run Demo** emits `council:start`. The council handler looks up the roster and sends each character a `character:move` with its assigned chair's floor coordinates. Each Character follows a route planned against the fixed floor to its assigned chair through the doors and corridor, avoiding walls, furniture, and closed-off areas. If no path exists, the character stays put. Characters do not block one another. The dialogue script delays the first lines by six seconds; it does not wait for an arrival signal.
- Every accepted `character:move` carries a `moveId`. After the Character reaches the requested destination and updates its state, it emits one `character:move-succeeded` for the addressed Agent with the final coordinates and whether it sat. An invalid or unreachable destination emits `character:move-failed` with the same `moveId` instead of reporting arrival.
- When a completion instance is injected, a council start also selects one Character with the injected random source. That Character waits for its own seating acknowledgment, or proceeds immediately if already seated, requests one short joke through its Agent session, and speaks the result. A matching move failure or rejected request adds no line, and scripted dialogue is unchanged.
- In the debugger, **Council Start** sends Characters to their chairs without starting the scripted dialogue. **Character Speak** sends a line to the selected Character. **Character Move** lets you select a Character, enter whole-number floor coordinates, and optionally have the Character sit on arrival. Blocked or unreachable destinations leave the Character in place and emit a failure acknowledgment. The Event Log shows the latest 50 events, newest first, including manual, scripted, and council-triggered moves and their acknowledgments. Clearing the log does not change the game.
- **Show obstacles** toggles a red overlay on the floor. Red marks where a character's ground position cannot go, including room for the full width of the character sprite beside walls and furniture. The toggle is off by default and does not change movement.
- An agent-targeted `character:speak` event carries an agent ID and text. The matching character displays the line in a speech bubble. Each character finishes its current action before starting the next; different characters can speak at the same time if their lines are sent without a delay.

- Speech bubbles show a single-line preview ending in `...` when truncated; the chat keeps the full dialogue. While an Agent's Council completion request is pending, its Character displays `thinking...` instead. This temporary status does not enter the speech queue or chat dialogue, and clears when the request succeeds, fails, times out, or is closed. An explicit speech action also clears the status so Council timeout dialogue remains visible.
- Hovering over a Character shows only their name. Moving away hides it. Clicking a Character does not open an inspection panel or issue a game command.
- The demo runs once per app session. After the last line, the speech bubbles clear, the Characters stay seated, and the game produces no further scripted activity. There is no replay or reset control.
- The backend drives Characters through this same single-feed architecture. In development the demo scenario is synthetic, while live News Items arrive over the SSE adapter and use the same event bus. See [News](../../features/news.md) for the delivery contract.
