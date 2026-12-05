import { Check } from "@sinclair/typebox/value";
import { type Events, eventValidation } from "@swarmex/events";
import type { AppEvent } from "../../app-event";

type EventSourceLike = Readonly<{
  addEventListener(
    type: "message",
    listener: (event: MessageEvent) => void,
  ): void;
  close(): void;
}>;

export type EventSourceConstructor = new (url: string) => EventSourceLike;

export type NewsStreamOptions = Readonly<{
  url?: string;
  EventSource?: EventSourceConstructor;
}>;

/** Only `news:item` frames are forwarded; history and other events are ignored. */
export function startNewsStream(
  events: Pick<AppEvent, "dispatchEvent">,
  {
    url = "/api/news/events",
    EventSource = globalThis.EventSource,
  }: NewsStreamOptions = {},
): () => void {
  if (!EventSource) return () => {};
  const source = new EventSource(url);
  source.addEventListener("message", (message) => {
    if (typeof message.data !== "string") return;
    let payload: unknown;
    try {
      payload = JSON.parse(message.data);
    } catch {
      return;
    }
    if (!Check(eventValidation, payload)) return;
    if (payload.type !== "news:item") return;
    events.dispatchEvent(payload as Events);
  });
  return () => source.close();
}
