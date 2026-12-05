import { expect, test } from "@playwright/test";
import type { Events } from "@swarmex/events";
import type { Schedule } from "../src/demo-runner";
import { mountDemo } from "../src/demo-session";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import type { Game } from "../src/game/game";
import { createScenarioClock } from "./scenario-clock";

const cue = { type: "council:start" } as const;

function mountSession(
  feed: SyntheticEventFeed,
  onReady: (runDemo: () => boolean) => void = () => {},
  schedule?: Schedule,
) {
  let sceneReady!: () => void;
  let game!: Game;
  let destroyed = false;
  const dispose = mountDemo(
    feed,
    (mountedGame, ready) => {
      game = mountedGame;
      sceneReady = ready;
      return () => {
        destroyed = true;
      };
    },
    onReady,
    schedule,
    { isCompletionConfigured: () => true },
  );
  return { game, sceneReady, dispose, isDestroyed: () => destroyed };
}

test("all three inhabitants receive the first council cue sent when the scene becomes ready", () => {
  const feed = new SyntheticEventFeed();
  const session = mountSession(feed, () => {
    expect(feed.dispatchEvent(cue)).toBe(true);
  });

  expect(feed.dispatchEvent(cue)).toBe(false);
  session.sceneReady();
  session.game.advance(100);
  expect(session.game.inhabitants.map(({ state }) => state.activity)).toEqual([
    "walking",
    "walking",
    "walking",
  ]);
  session.game.advance(6_000);
  expect(session.game.inhabitants.map(({ state }) => state)).toEqual([
    {
      name: "Mira",
      position: { x: 49, y: 79 },
      activity: "seated",
      speech: null,
    },
    {
      name: "Orin",
      position: { x: 125, y: 79 },
      activity: "seated",
      speech: null,
    },
    {
      name: "Sable",
      position: { x: 87, y: 112 },
      activity: "seated",
      speech: null,
    },
  ]);
  session.dispose();
});

test("readiness does not send a cue; teardown stops delivery and destroys the scene", () => {
  const feed = new SyntheticEventFeed();
  const session = mountSession(feed);
  const before = session.game.inhabitants.map(({ state }) => state);
  const received: Events[] = [];
  feed.addEventListener("council:start", (event) => received.push(event));
  session.sceneReady();
  session.game.advance(6_000);
  expect(received).toEqual([]);
  expect(session.game.inhabitants.map(({ state }) => state)).toEqual(before);

  session.dispose();
  expect(session.isDestroyed()).toBe(true);
  expect(feed.dispatchEvent(cue)).toBe(false);
  expect(received).toEqual([]);

  // A subsequent session must not wake the old Characters or council handler.
  feed.start();
  const moves: Events[] = [];
  feed.addEventListener("character:move", (event) => moves.push(event));
  feed.dispatchEvent(cue);
  expect(moves).toEqual([]);
  feed.dispatchEvent({
    type: "character:move",
    moveId: "after-teardown",
    agentId: "mira",
    x: 49,
    y: 79,
  });
  session.game.advance(6_000);
  expect(session.game.inhabitants.map(({ state }) => state)).toEqual(before);
});

test("a scene becoming ready after teardown cannot restart the feed", () => {
  const feed = new SyntheticEventFeed();
  const ready: string[] = [];
  const session = mountSession(feed, () => ready.push("ready"));
  session.dispose();
  session.sceneReady();
  expect(ready).toEqual([]);
  expect(feed.dispatchEvent(cue)).toBe(false);
});

test("a second move waits for that Character to arrive at council", () => {
  const feed = new SyntheticEventFeed();
  const session = mountSession(feed);
  const {
    newsReader: mira,
    characters: [orin, sable],
  } = session.game;
  session.sceneReady();
  feed.dispatchEvent(cue);
  session.game.advance(100);
  feed.dispatchEvent({
    type: "character:move",
    moveId: "council-then-elsewhere",
    agentId: "mira",
    x: 119,
    y: 196,
  });
  session.game.advance(6_000);
  expect(mira.state).toMatchObject({
    position: { x: 49, y: 79 },
    activity: "seated",
  });
  session.game.advance(6_000);
  expect(mira.state).toMatchObject({
    position: { x: 119, y: 196 },
    activity: "idle",
  });
  expect(orin.state.activity).toBe("seated");
  expect(sable.state.activity).toBe("seated");
  session.dispose();
});

test("Run Demo sends one conversation and leaves the Characters seated with no bubbles", () => {
  const clock = createScenarioClock();
  const feed = new SyntheticEventFeed();
  let runDemo!: () => boolean;
  const session = mountSession(
    feed,
    (run) => {
      runDemo = run;
    },
    clock.schedule,
  );
  const received: Events[] = [];
  feed.addEventListener("council:start", (event) => received.push(event));
  feed.addEventListener("character:speak", (event) => received.push(event));
  const speech = () =>
    session.game.inhabitants.map(({ state }) => state.speech);

  try {
    session.sceneReady();
    expect(runDemo()).toBe(true);
    expect(runDemo()).toBe(false);
    expect(received).toEqual([cue]);

    session.game.advance(6_000);
    clock.advance(5_999);
    expect(received).toEqual([cue]);
    clock.advance(1);
    session.game.advance(16);
    expect(speech()).toEqual(["Welcome.", null, "The gold is secure."]);

    session.game.advance(2_600);
    expect(speech()).toEqual([null, null, null]);
    clock.advance(2_600);
    session.game.advance(16);
    expect(speech()).toEqual([null, "Ledger next.", null]);
    expect(received).toEqual([
      cue,
      { type: "character:speak", agentId: "mira", text: "Welcome." },
      {
        type: "character:speak",
        agentId: "sable",
        text: "The gold is secure.",
      },
      { type: "character:speak", agentId: "orin", text: "Ledger next." },
    ]);

    session.game.advance(3_000);
    const finishedTranscript = [...received];
    expect(runDemo()).toBe(false);
    clock.advance(12_000);
    session.game.advance(6_000);
    expect(received).toEqual(finishedTranscript);
    expect(speech()).toEqual([null, null, null]);
    expect(session.game.inhabitants.map(({ state }) => state.activity)).toEqual(
      ["seated", "seated", "seated"],
    );
  } finally {
    session.dispose();
  }
});

test("teardown during the council delay cancels the remaining script", () => {
  const clock = createScenarioClock();
  const feed = new SyntheticEventFeed();
  const spoken: Events[] = [];
  const session = mountSession(feed, (run) => run(), clock.schedule);
  feed.addEventListener("character:speak", (event) => spoken.push(event));

  session.sceneReady();
  session.dispose();
  // A new consumer on that feed must not receive the disposed session's lines.
  feed.start();
  clock.advance(12_000);
  expect(spoken).toEqual([]);
});

test("the shared feed rejects malformed moves before delivery", () => {
  const feed = new SyntheticEventFeed();
  const received: Events[] = [];
  feed.addEventListener("character:move", (event) => received.push(event));
  feed.start();
  const incomplete = { type: "character:move", agentId: "mira", x: 49 };
  expect(feed.dispatchEvent(incomplete as Events)).toBe(false);
  expect(received).toEqual([]);
});
