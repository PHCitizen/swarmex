import { expect, test } from "@playwright/test";
import type { Events } from "@swarmex/events";
import {
  frontdeskTables,
  newsReaderOffice,
} from "../src/game/building/building";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { characterRoster, Game } from "../src/game/game";

function openGame(isCompletionConfigured: () => boolean) {
  let calls = 0;
  const feed = new SyntheticEventFeed();
  const game = new Game({
    completion: {
      createChatCompletion: async () => {
        calls += 1;
        return "{}";
      },
    },
    isCompletionConfigured,
  });
  const disconnect = game.connect(feed);
  const moves: Extract<Events, { type: "character:move" }>[] = [];
  const results: Events[] = [];
  feed.addEventListener("character:move", (e) => moves.push(e));
  feed.addEventListener("character:move-succeeded", (e) => results.push(e));
  feed.addEventListener("character:move-failed", (e) => results.push(e));
  feed.start();
  return {
    feed,
    game,
    moves,
    results,
    completionCalls: () => calls,
    disconnect,
  };
}

test("News Reader completes queued moves from office bed to Mailbox approach and Council seat independently of the Character roster", () => {
  expect(characterRoster.map(({ name }) => name)).toEqual(["Orin", "Sable"]);
  const { feed, game, moves, results, disconnect } = openGame(() => true);

  const rosterBefore = game.characters.map(({ state }) => state);
  expect(
    rosterBefore.map(({ name, position }) => ({ name, position })),
  ).toEqual([
    {
      name: "Orin",
      position: { x: frontdeskTables.ETH.x + 24, y: frontdeskTables.ETH.y },
    },
    {
      name: "Sable",
      position: { x: frontdeskTables.HBAR.x + 24, y: frontdeskTables.HBAR.y },
    },
  ]);
  expect(game.newsReader.state).toEqual({
    name: "Mira",
    position: newsReaderOffice.bedPosition,
    activity: "idle",
    speech: null,
  });

  feed.dispatchEvent({
    type: "character:move",
    moveId: "to-mailbox",
    agentId: "mira",
    x: 356,
    y: 118,
  });
  feed.dispatchEvent({
    type: "character:move",
    moveId: "to-council",
    agentId: "mira",
    x: 49,
    y: 79,
    sitOnArrival: true,
  });

  game.advance(100);
  expect(results).toEqual([]);
  expect(game.newsReader.state.activity).toBe("walking");

  game.advance(6_000);
  expect(results).toHaveLength(1);
  expect(game.newsReader.state).toMatchObject({
    position: { x: 356, y: 118 },
    activity: "idle",
  });

  game.advance(6_000);
  expect(results).toEqual([
    {
      type: "character:move-succeeded",
      moveId: "to-mailbox",
      agentId: "mira",
      x: 356,
      y: 118,
      sat: false,
    },
    {
      type: "character:move-succeeded",
      moveId: "to-council",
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
  expect(results).toHaveLength(2);
  expect(moves.filter((m) => m.agentId !== "mira")).toEqual([]);
  expect(game.characters.map(({ state }) => state)).toEqual(rosterBefore);
  feed.stop();
  disconnect();
});

test("News Reader sleeps at the office bed when unconfigured, wakes without news, and returns to bed when disabled", () => {
  let configured = false;
  const { feed, game, results, completionCalls, disconnect } = openGame(
    () => configured,
  );

  expect(game.newsReader.state).toEqual({
    name: "Mira",
    position: newsReaderOffice.bedPosition,
    activity: "sleeping",
    speech: null,
  });

  game.advance(2_000);
  expect(game.newsReader.state.activity).toBe("sleeping");

  configured = true;
  game.advance(100);
  expect(game.newsReader.state).toMatchObject({
    position: newsReaderOffice.bedPosition,
    activity: "idle",
  });

  feed.dispatchEvent({
    type: "character:move",
    moveId: "to-mailbox",
    agentId: "mira",
    x: 356,
    y: 118,
  });
  game.advance(6_000);
  expect(results).toHaveLength(1);
  expect(game.newsReader.state.position).toEqual({ x: 356, y: 118 });

  configured = false;
  game.advance(100);
  expect(game.newsReader.state.activity).toBe("walking");

  game.advance(6_000);
  expect(game.newsReader.state).toMatchObject({
    position: newsReaderOffice.bedPosition,
    activity: "sleeping",
  });
  expect(completionCalls()).toBe(0);
  feed.stop();
  disconnect();
});
