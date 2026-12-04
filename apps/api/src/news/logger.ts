import type { AppEvent } from "../app-event";
import type { createNews } from "./index";

/** Subscribe at the current end; existing News Items are not replayed. */
export function registerNewsLogger(
  events: Pick<AppEvent, "addEventListener">,
  news: Pick<ReturnType<typeof createNews>, "currentCursor" | "readAfter">,
  logger: Pick<Console, "log" | "error">,
): () => void {
  let cursor = news.currentCursor();
  let draining = false;
  return events.addEventListener("news:added", () => {
    if (draining) return;
    draining = true;
    try {
      for (;;) {
        const items = news.readAfter(cursor);
        if (items.length === 0) break;
        for (const item of items) {
          logger.log(`[News] ${item.sourceDisplayName}: ${item.title}`);
        }
        cursor = items[items.length - 1].cursor;
      }
    } catch (error) {
      // Leave the cursor at the last successfully logged batch for the next wake-up.
      logger.error("Could not log News Items.", error);
    } finally {
      draining = false;
    }
  });
}
