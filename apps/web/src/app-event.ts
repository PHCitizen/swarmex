import type { Events } from "@swarmex/events";

type EventOf<K extends Events["type"]> = Extract<Events, { type: K }>;

export class AppEvent {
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

  dispatchEvent(event: Events): boolean {
    return this.#target.dispatchEvent(
      new CustomEvent(event.type, { detail: event }),
    );
  }
}
