import type { Events } from "@swarmex/events";
import type { AppEvent } from "../app-event";
import { eventControls } from "./event-controls";

export type LogEntry = Readonly<{
  id: number;
  at: Date;
  event: Events;
}>;

export function observeEvents(
  feed: Pick<AppEvent, "addEventListener">,
  record: (entry: LogEntry) => void,
): () => void {
  let id = 0;
  const observedTypes = [
    ...eventControls.map(({ type }) => type),
    "council:end",
    "news:item",
    "news:delivered",
    "character:move-succeeded",
    "character:move-failed",
  ] satisfies readonly Events["type"][];
  const unsubscribe = observedTypes.map((type) =>
    feed.addEventListener(type, (event) =>
      record({ id: ++id, at: new Date(), event }),
    ),
  );
  return () => {
    for (const stop of unsubscribe) stop();
  };
}

export function prependEvent(
  log: readonly LogEntry[],
  entry: LogEntry,
): readonly LogEntry[] {
  return [entry, ...log.slice(0, 49)];
}
