---
name: event-conventions
description: Events across module seams. Use when defining an event contract, wiring an events barrel, or changing how one module triggers another.
---

# Event conventions

An event carries data to a module that owns the reaction. Send events across module seams; the receiving module applies its own rules and updates its own state.

## Define the contract

Keep all event contracts under `events/` in the shared workspace package. Choose filenames and subfolders that fit the events being grouped; only the public entry point has a fixed path. Keep handlers and state in the consuming modules. Each event has a distinct `type` discriminator. In each contract file (such as `events/character-actions.ts`), export the TypeBox schema union as `eventValidation` and derive `Events` from it:

```ts
import * as t from "@sinclair/typebox";

const move = t.Object({
  type: t.Literal("character:move"),
  agentId: t.String(),
  x: t.Number(),
  y: t.Number(),
});
const speak = t.Object({
  type: t.Literal("character:speak"),
  agentId: t.String(),
  text: t.String(),
});

export const eventValidation = t.Union([move, speak]);
export type Events = t.Static<typeof eventValidation>;
```

## Register the contract

Compose leaf exports in the shared package's `events/index.ts`. Use intermediate barrels when a group spans multiple files. At each barrel, import both exports from each immediate child under distinct names and include the same children in both unions:

```ts
import * as t from "@sinclair/typebox";
import {
  type Events as CharacterEvents,
  eventValidation as characterValidation,
} from "./character-actions";
import {
  type Events as CouncilEvents,
  eventValidation as councilValidation,
} from "./council";

export const eventValidation = t.Union([characterValidation, councilValidation]);
export type Events = CharacterEvents | CouncilEvents;
```

Compose child contracts without redefining their schemas. Consumers import from the shared package's public event entry point: use `Events` to type the feed and `eventValidation` to validate incoming data before fan-out.

## Listen and dispatch

Inject the application-owned `AppEvent` instance. `addEventListener(type, callback)` accepts only types from the shared `Events` union, gives the callback the matching payload directly, and returns a cleanup function. `dispatchEvent(payload)` accepts only a shared `Events` payload. A plugin uses both methods on the same instance.

Keep `EventTarget` private so its native overloads are not part of the public interface. `CustomEvent` is an implementation detail.

```ts
type EventOf<K extends Events["type"]> = Extract<Events, { type: K }>;

class AppEvent {
  readonly #target = new EventTarget();

  addEventListener<K extends Events["type"]>(
    type: K,
    callback: (event: EventOf<K>) => void,
  ): () => void {
    const listener = (event: Event) => {
      callback((event as CustomEvent<EventOf<K>>).detail);
    };
    this.#target.addEventListener(type, listener);
    return () => this.#target.removeEventListener(type, listener);
  }

  dispatchEvent(event: Events): void {
    this.#target.dispatchEvent(new CustomEvent(event.type, { detail: event }));
  }
}
```

## Extend with a handler

Add composite behavior as a plugin: define a new event contract, then register a listener that dispatches existing events. Inject the references the handler needs through their smallest public interface. Keep the existing feed and receiving handlers unchanged.

For example, a `group:move` handler takes a read-only roster lookup that returns current Character IDs. It sends one `character:move` per ID; each Character receives its own event through its queue and owns the movement.

```ts
function registerGroupMove(
  events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  getRoster: () => readonly { readonly agentId: string }[],
): () => void {
  return events.addEventListener("group:move", ({ x, y }) => {
    for (const { agentId } of getRoster()) {
      events.dispatchEvent({ type: "character:move", agentId, x, y });
    }
  });
}
```

Register the plugin at startup and call its returned cleanup function at teardown. The roster supplies targeting data; only the Character handler changes Character state.

Before finishing, trace each changed schema to both root exports and each follow-up event to the handler that owns the reaction. For new plugins, check that teardown removes the listener and that existing handlers needed no changes.
