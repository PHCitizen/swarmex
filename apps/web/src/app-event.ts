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

/** Wait for the first matching event, with an optional timeout or abort signal. */
export function waitForEvent<K extends Events["type"]>(
  events: Pick<AppEvent, "addEventListener">,
  type: K,
  filter: (event: EventOf<K>) => boolean,
  { timeout, signal }: { timeout?: number; signal?: AbortSignal },
): Promise<EventOf<K>> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }

    const stop = events.addEventListener(type, (event) => {
      try {
        if (!filter(event)) return;
      } catch (error) {
        cleanup();
        reject(error);
        return;
      }
      cleanup();
      resolve(event);
    });
    const timer =
      timeout === undefined
        ? undefined
        : setTimeout(() => {
            cleanup();
            reject(
              new Error(`Timed out waiting for ${type} after ${timeout} ms.`),
            );
          }, timeout);
    signal?.addEventListener("abort", abort);

    function abort(): void {
      cleanup();
      reject(signal?.reason);
    }

    function cleanup(): void {
      stop();
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  });
}
