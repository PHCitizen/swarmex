# Frontend architecture

The frontend lives in `apps/web`, the first app in a pnpm workspace. Pin Node.js and pnpm for tooling and use strict TypeScript. Vite builds the app, React hosts the game and surrounding UI, and Phaser renders the world. Use TypeScript 7 for type checking and Biome for formatting and linting. The frontend does not use Effect. The events package is the shared contract; keep renderer and game behavior in `apps/web`.

## Game source layout

In `apps/web/src/game/`, `game.ts` assembles the Characters and council handlers. The subfolders group code by responsibility: `building/` owns floor geometry, navigation, and the Phaser scene; `character/` owns Character behavior, sprites, and move IDs; `council/` owns seating and joke handlers; `completion/` owns the chat completion port and event adapter; `events/` owns the demo feed, not the shared event contracts; `news/` owns the session-only News District, its outlet buildings, delivery vehicles, and the live `news:item` transport.

## Ownership and data flow

```text
Application parent creates and owns one AppEvent instance
  SyntheticEventFeed extends AppEvent for the demo
                     ↓ dispatches on the same instance
            game listeners and plugins
```

The application parent injects one event bus. The demo uses `SyntheticEventFeed`, a subclass of `AppEvent` that validates incoming events once before dispatch. Game listeners and plugins only use the `AppEvent` interface. The live news client (`game/news/news-stream.ts`) is an `EventSource` transport that validates each frame against the shared schema and dispatches it on the same bus, so consumers cannot tell which transport delivered an event. At startup, `Game` connects its Characters, registers a council seating plugin, and subscribes the News City to `news:item`. The council plugin listens for `council:start`, looks up the roster and assigned chairs, and dispatches one `character:move` per roster entry with a fresh `moveId`, the chair's floor coordinates, and `sitOnArrival: true`. Each Character queues only actions addressed to its backing Agent and advances along the requested route. After arrival it emits one `character:move-succeeded` with that `moveId`, the addressed Agent, final coordinates, and whether it sat; a rejected route emits `character:move-failed` with the same `moveId` instead of arriving. The floor navigation plans the fixed Frontdesk-to-chair routes before startup; Characters do not know their council seat assignments.

`SyntheticEventFeed` starts inactive. The game host starts it only after the Phaser scene is ready and game consumers have subscribed. On teardown, the host stops it before removing the Character and plugin listeners and destroying the game. While inactive, the synthetic feed rejects every dispatch without queueing it, including direct dispatches from plugins. The base `AppEvent` has no readiness gate. Once the feed is ready, **Run Demo** invokes the session's one-shot scenario runner. The runner rejects repeat invocations, and teardown cancels pending sends before stopping the feed.

## State ownership

The game module owns shared game state. Each character is its own module and owns its individual state and FIFO event queue. It processes one matching event at a time, keeping it at the head of the queue until its action completes (arrival at the requested position or expiry of the speech bubble). Different characters process their queues independently. Keep these modules in plain TypeScript. React hosts the game and spectator controls; Phaser renders and animates the world. Neither the React UI nor the Phaser scene is the source of truth for game or character behavior.

`Game` accepts an optional injected `ChatCompletion` port. When present, it registers the council joke extension after seating. On `council:start`, the extension picks one roster member with an injected random source, waits for that member's correlated seating success, or proceeds immediately when the member is already seated. It requests one short joke using the member's Agent session and dispatches one addressed `character:speak` only after success. A matching move failure or rejected completion adds no speech. Teardown removes the extension listeners and invalidates any in-flight request.

For event contracts and cross-module reactions, follow [Event conventions](../../../.agents/skills/event-conventions/SKILL.md). `@swarmex/events` exports the shared `Events` type and TypeBox `eventValidation` schema from `packages/events/src/events/index.ts`. The package owns contracts only; the frontend owns the feed and handlers. The demo runner and debugger use the same `AppEvent` API as game consumers. The debugger controls build typed events and log events delivered by the feed, including `character:move` events dispatched by the council handler. **Run Demo** uses the session's existing runner, not a separate debugger runner. Keep the synthetic scenario in a dedicated file exporting a typed array of game events and demo-only `sleep` entries, with one entry per line and a Biome formatter ignore scoped to the array. The demo runner consumes `sleep` entries as delays before sending subsequent events; it never publishes them to the feed. It does not wait for game state or action completion.

Keep transport details private to the feed implementation. The synthetic source and live SSE adapter use the same consumer interface so switching sources does not change how the game receives events. See [Building demo](../../features/game/building-demo.md) for player-visible behavior and [News](../../features/news.md) for the ingestion and delivery contract.

## Settings

The `apps/web/src/settings/` module owns the **Open settings** dialog, mounted in both development and production independently of the development-only debugger. It contains **Completion Settings** for the AI provider and **Swap Settings** for a dedicated Hedera testnet account, with one **Save** action. `AppSettings` reads and writes one browser storage record and applies saved values to the `completion-settings/` store and the `swap-settings/SigningSession`. The browser completion runtime reads the latest provider settings for new requests. See [Browser Settings](../../features/browser-settings.md) for the opt-in persistence behavior.

Settings, chat, and the manual debugger share one Signing Session. Public snapshots expose only the account ID and whether a key is set. A blank private-key field clears the key on Save without cancelling an already confirmed attempt. Page exit scrubs the live signing key without changing the remembered settings.

## Rendering

### Update, then render

Advance the simulation before drawing the frame. Today Phaser supplies the frame delta to `Game.advance(delta)`, then draws the resulting Character and News City state. `Game`, its Characters, and `NewsCity` own that state; Phaser owns scene objects and visual animation. React owns UI state, such as viewport controls, rather than mirroring simulation state on every tick.

Pass a getter across the React–Phaser seam so the scene can stay mounted while state changes. The viewport already uses `() => floorView.current`. For values backed by React `useState`, initialize a ref from the state, publish each committed value to `ref.current` in `useLayoutEffect`, and pass `() => ref.current` when mounting Phaser. Return the scene teardown from the mount effect.

Create scene objects once. Each frame, take a read-only snapshot (`const view = readView()`) and pass slices to drawing functions (`sprite.render(view.character)`). Passing `readView().character` to setup instead captures that object; replacing it later leaves the sprite with the old value. Callbacks that run outside the frame should read through the getter when they run.

Keep floor art and hit testing in logical floor coordinates. `floorSize` describes the building interior and its navigation; `worldSize` describes the whole camera frame, including the News District east of the driveway. Fit and pointer conversion use `worldSize`, while Character, room, and obstacle coordinates stay in the unchanged `floorSize` space. Phaser renders into a higher-resolution canvas and rasterizes text at the same scale, so enlarging the page does not just stretch a low-resolution frame. Keep sprite pixels aligned to the logical grid, and convert canvas pointer coordinates back to floor coordinates before hit testing. The development-only obstacle overlay draws blocked cells from the same walkability grid used for routing.

## Verification

Default to plain TypeScript unit tests for functions and event-driven behavior. Send events through the injected feed and assert observable outcomes, such as which Character acts, when an action starts or completes, and what happens after teardown. Keep these tests independent of Phaser and the browser. News City tests dispatch `news:item` events and step `NewsCity.advance` directly to assert outlet reuse, deduplication, delivery, return-to-origin, and headline expiry.

Verify the UI only when the behavior needs a browser to observe, such as hover or visual placement. Ask a reviewer agent to run the demo, send the relevant event through the debug controls if available (otherwise use the existing UI), and return what it observed with a screenshot when helpful. Use screenshots as evidence, not as exact-pixel assertions. Add an automated browser test only when the regression warrants it and cannot be covered at the TypeScript or event seam.
