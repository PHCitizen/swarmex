import { expect, test } from "@playwright/test";
import type { Events } from "@swarmex/events";
import { createDemoRunner } from "../src/demo-runner";
import { SyntheticEventFeed } from "../src/game/event-feed";

const cue = { type: "council:start" } as const;
const first = {
  type: "character:speak",
  agentId: "mira",
  text: "First.",
} as const;
const second = {
  type: "character:speak",
  agentId: "sable",
  text: "Second.",
} as const;

function startFeed() {
  const feed = new SyntheticEventFeed();
  const received: { event: Events; at: number }[] = [];
  const record = (event: Events) =>
    received.push({ event, at: performance.now() });
  feed.addEventListener("council:start", record);
  feed.addEventListener("character:speak", record);
  feed.start();
  return {
    feed,
    received,
    transcript: () => received.map(({ event }) => event),
  };
}

test("sleep delays the next send without publishing a feed event", async () => {
  const { feed, received, transcript } = startFeed();
  const demo = createDemoRunner(feed, [cue, { type: "sleep", ms: 80 }, first]);

  try {
    demo.run();
    expect(transcript()).toEqual([cue]);
    await expect.poll(transcript).toEqual([cue, first]);
    // Timers can round to the nearest millisecond.
    expect(received[1].at - received[0].at).toBeGreaterThanOrEqual(78);
  } finally {
    demo.cancel();
  }
});

test("with no sleep, adjacent sends publish immediately", () => {
  const { feed, transcript } = startFeed();
  const demo = createDemoRunner(feed, [cue, first, second]);
  demo.run();
  expect(transcript()).toEqual([cue, first, second]);
});
