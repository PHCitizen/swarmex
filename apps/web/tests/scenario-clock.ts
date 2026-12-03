import type { Schedule } from "../src/demo-runner";

export function createScenarioClock() {
  let now = 0;
  const pending = new Map<() => void, number>();
  const schedule: Schedule = (delayMs, send) => {
    const task = () => send();
    pending.set(task, now + delayMs);
    return () => pending.delete(task);
  };

  return {
    schedule,
    advance(elapsedMs: number) {
      const until = now + elapsedMs;
      while (true) {
        const next = [...pending].sort((a, b) => a[1] - b[1])[0];
        if (!next || next[1] > until) break;
        const [task, due] = next;
        now = due;
        pending.delete(task);
        task();
      }
      now = until;
    },
  };
}
