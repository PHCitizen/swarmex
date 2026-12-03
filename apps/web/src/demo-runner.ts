import type { AppEvent } from "./app-event";
import { councilScenario, type ScenarioEntry } from "./council-scenario";

export type Schedule = (delayMs: number, resume: () => void) => () => void;

const scheduleTimeout: Schedule = (delayMs, resume) => {
  const timer = setTimeout(resume, delayMs);
  return () => clearTimeout(timer);
};

export function createDemoRunner(
  feed: Pick<AppEvent, "dispatchEvent">,
  scenario: readonly ScenarioEntry[] = councilScenario,
  schedule: Schedule = scheduleTimeout,
) {
  let canRun = true;
  let nextEntry = 0;
  let cancelSleep: (() => void) | undefined;

  function sendUntilSleep() {
    cancelSleep = undefined;
    while (nextEntry < scenario.length) {
      const entry = scenario[nextEntry++];
      if (entry.type === "sleep") {
        cancelSleep = schedule(entry.ms, sendUntilSleep);
        return;
      }
      feed.dispatchEvent(entry);
    }
  }

  return {
    run() {
      if (!canRun) return false;
      canRun = false;
      sendUntilSleep();
      return true;
    },
    cancel() {
      canRun = false;
      nextEntry = scenario.length;
      cancelSleep?.();
      cancelSleep = undefined;
    },
  };
}
