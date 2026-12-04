import { expect, test } from "@playwright/test";
import type { Events } from "@swarmex/events";
import { createDemoRunner } from "../src/demo-runner";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { createScenarioClock } from "./scenario-clock";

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
  const transcript: Events[] = [];
  const record = (event: Events) => transcript.push(event);
  feed.addEventListener("council:start", record);
  feed.addEventListener("character:speak", record);
  feed.start();
  return { feed, transcript };
}

test("sleep delays the next send without publishing a feed event", () => {
  const { feed, transcript } = startFeed();
  const clock = createScenarioClock();
  const demo = createDemoRunner(
    feed,
    [cue, { type: "sleep", ms: 80 }, first],
    clock.schedule,
  );

  demo.run();
  clock.advance(79);
  expect(transcript).toEqual([cue]);
  clock.advance(1);
  expect(transcript).toEqual([cue, first]);
});

test("with no sleep, adjacent sends publish immediately", () => {
  const { feed, transcript } = startFeed();
  const demo = createDemoRunner(feed, [cue, first, second]);
  demo.run();
  expect(transcript).toEqual([cue, first, second]);
});
