import type { AppEvent } from "../app-event";
import type { Position } from "./building";

export function registerCouncilSeating(
  events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  roster: readonly Readonly<{ agentId: string; chair: Position }>[],
): () => void {
  return events.addEventListener("council:start", () => {
    for (const { agentId, chair } of roster) {
      events.dispatchEvent({
        type: "character:move",
        agentId,
        x: chair.x,
        y: chair.y,
        sitOnArrival: true,
      });
    }
  });
}
