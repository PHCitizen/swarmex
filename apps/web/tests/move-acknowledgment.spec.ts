import { expect, test } from "@playwright/test";
import type { Events } from "@swarmex/events";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import type { Game } from "../src/game/game";
import { mountGame } from "../src/game-session";

function startSession() {
  const feed = new SyntheticEventFeed();
  let game!: Game;
  let sceneReady!: () => void;
  const dispose = mountGame(
    feed,
    (mountedGame, ready) => {
      game = mountedGame;
      sceneReady = ready;
      return () => {};
    },
    () => {},
    { isCompletionConfigured: () => true },
  );
  sceneReady();
  return { feed, game, dispose };
}

function watchMoveResults(feed: SyntheticEventFeed) {
  const results: Events[] = [];
  const stopSucceeded = feed.addEventListener(
    "character:move-succeeded",
    (event) => results.push(event),
  );
  const stopFailed = feed.addEventListener("character:move-failed", (event) =>
    results.push(event),
  );
  return {
    results,
    stop: () => {
      stopSucceeded();
      stopFailed();
    },
  };
}

test("a Character acknowledges arrival once with the final position and sitting", () => {
  const { feed, game, dispose } = startSession();
  const results = watchMoveResults(feed);

  try {
    expect(
      feed.dispatchEvent({
        type: "character:move",
        moveId: "seat-mira",
        agentId: "mira",
        x: 49,
        y: 79,
        sitOnArrival: true,
      }),
    ).toBe(true);

    game.advance(100);
    expect(results.results).toEqual([]);

    game.advance(6_000);
    expect(results.results).toEqual([
      {
        type: "character:move-succeeded",
        moveId: "seat-mira",
        agentId: "mira",
        x: 49,
        y: 79,
        sat: true,
      },
    ]);
    expect(game.newsReader.state).toMatchObject({
      position: { x: 49, y: 79 },
      activity: "seated",
    });

    game.advance(6_000);
    expect(results.results).toHaveLength(1);
  } finally {
    results.stop();
    dispose();
  }
});

test("an unreachable move acknowledges an error and leaves the Character in place", () => {
  const { feed, game, dispose } = startSession();
  const results = watchMoveResults(feed);
  const before = game.newsReader.state;

  try {
    expect(
      feed.dispatchEvent({
        type: "character:move",
        moveId: "blocked-mira",
        agentId: "mira",
        x: 0,
        y: 0,
        sitOnArrival: true,
      }),
    ).toBe(true);

    game.advance(6_000);
    expect(results.results).toEqual([
      {
        type: "character:move-failed",
        moveId: "blocked-mira",
        agentId: "mira",
      },
    ]);
    expect(game.newsReader.state).toEqual(before);
  } finally {
    results.stop();
    dispose();
  }
});

test("queued moves acknowledge only their own move ID", () => {
  const { feed, game, dispose } = startSession();
  const results = watchMoveResults(feed);

  try {
    feed.dispatchEvent({
      type: "character:move",
      moveId: "to-chair",
      agentId: "mira",
      x: 49,
      y: 79,
      sitOnArrival: true,
    });
    feed.dispatchEvent({
      type: "character:move",
      moveId: "to-frontdesk",
      agentId: "mira",
      x: 119,
      y: 196,
    });

    game.advance(100);
    expect(results.results).toEqual([]);

    game.advance(6_000);
    expect(results.results).toEqual([
      {
        type: "character:move-succeeded",
        moveId: "to-chair",
        agentId: "mira",
        x: 49,
        y: 79,
        sat: true,
      },
    ]);

    game.advance(6_000);
    expect(results.results).toEqual([
      {
        type: "character:move-succeeded",
        moveId: "to-chair",
        agentId: "mira",
        x: 49,
        y: 79,
        sat: true,
      },
      {
        type: "character:move-succeeded",
        moveId: "to-frontdesk",
        agentId: "mira",
        x: 119,
        y: 196,
        sat: false,
      },
    ]);
  } finally {
    results.stop();
    dispose();
  }
});

test("council seating acknowledgments carry the dispatched move ID", () => {
  const { feed, game, dispose } = startSession();
  const moves: Extract<Events, { type: "character:move" }>[] = [];
  const stopMoves = feed.addEventListener("character:move", (event) =>
    moves.push(event),
  );
  const results = watchMoveResults(feed);

  try {
    feed.dispatchEvent({
      type: "council:start",
      headlines: "Test headline (CoinDesk): Material liquidity impact.",
    });
    const seating = moves.find((move) => move.agentId === "mira");
    if (!seating) throw new Error("Mira did not receive a seating move");

    game.advance(6_000);
    expect(
      results.results.find(
        (event) =>
          event.type === "character:move-succeeded" && event.agentId === "mira",
      ),
    ).toMatchObject({
      moveId: seating.moveId,
      x: 49,
      y: 79,
      sat: true,
    });
  } finally {
    stopMoves();
    results.stop();
    dispose();
  }
});
