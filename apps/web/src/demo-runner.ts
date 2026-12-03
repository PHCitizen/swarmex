import type { AppEvent } from "./app-event";
import { councilScenario, type ScenarioEntry } from "./council-scenario";

export function createDemoRunner(
  feed: Pick<AppEvent, "dispatchEvent">,
  scenario: readonly ScenarioEntry[] = councilScenario,
) {
  let available = true;
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function sendUntilSleep() {
    while (next < scenario.length) {
      const entry = scenario[next++];
      if (entry.type === "sleep") {
        timer = setTimeout(sendUntilSleep, entry.ms);
        return;
      }
      feed.dispatchEvent(entry);
    }
  }

  return {
    run() {
      if (!available) return false;
      available = false;
      sendUntilSleep();
      return true;
    },
    cancel() {
      available = false;
      next = scenario.length;
      clearTimeout(timer);
    },
  };
}
