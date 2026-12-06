import { expect, test } from "@playwright/test";
import type { Events } from "@swarmex/events";
import { councilChairs } from "../src/game/building/building";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import type { Game } from "../src/game/game";
import { mountGame } from "../src/game-session";

const cue = {
  type: "council:start",
  headlines:
    "Exchange halts withdrawals (CoinDesk): Freezes trading liquidity.",
} as const;

function mountSession(
  feed: SyntheticEventFeed,
  onReady: () => void = () => {},
) {
  let sceneReady!: () => void;
  let game!: Game;
  let destroyed = false;
  const dispose = mountGame(
    feed,
    (mountedGame, ready) => {
      game = mountedGame;
      sceneReady = ready;
      return () => {
        destroyed = true;
      };
    },
    onReady,
    { isCompletionConfigured: () => true, newsReaderCooldownMs: () => 0 },
  );
  return { game, sceneReady, dispose, isDestroyed: () => destroyed };
}

test("all five Council Characters receive the first council cue sent when the scene becomes ready", () => {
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
    "walking",
    "walking",
  ]);
  session.game.advance(6_000);
  expect(session.game.inhabitants.map(({ state }) => state)).toEqual([
    {
      name: "Mira",
      position: { x: 49, y: 79 },
      activity: "seated",
      speech: cue.headlines,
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
    {
      name: "Tess",
      position: { x: 87, y: 47 },
      activity: "seated",
      speech: null,
    },
    {
      name: "Ward",
      position: councilChairs.Ward,
      activity: "seated",
      speech: null,
    },
  ]);
  session.game.advance(5_000);
  expect(session.game.newsReader.state.speech).toBeNull();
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
    characters: [orin, sable, tess],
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
  session.game.advance(5_000);
  expect(mira.state).toMatchObject({
    position: { x: 49, y: 79 },
    activity: "seated",
    speech: null,
  });
  session.game.advance(6_000);
  expect(mira.state).toMatchObject({
    position: { x: 119, y: 196 },
    activity: "idle",
  });
  expect(orin.state.activity).toBe("seated");
  expect(sable.state.activity).toBe("seated");
  expect(tess.state.activity).toBe("seated");
  session.dispose();
});

test("the shared feed rejects malformed moves and council starts before delivery", () => {
  const feed = new SyntheticEventFeed();
  const received: Events[] = [];
  feed.addEventListener("character:move", (event) => received.push(event));
  feed.addEventListener("council:start", (event) => received.push(event));
  feed.start();
  const incomplete = { type: "character:move", agentId: "mira", x: 49 };
  expect(feed.dispatchEvent(incomplete as Events)).toBe(false);
  expect(
    feed.dispatchEvent({ type: "council:start" } as unknown as Events),
  ).toBe(false);
  expect(feed.dispatchEvent({ type: "council:start", headlines: "" })).toBe(
    false,
  );
  expect(received).toEqual([]);
});
