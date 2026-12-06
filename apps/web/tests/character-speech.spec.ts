import { expect, test } from "@playwright/test";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { Game } from "../src/game/game";

function startGame() {
  const feed = new SyntheticEventFeed();
  const game = new Game();
  game.connect(feed);
  feed.start();
  const speak = (agentId: string, text: string) =>
    feed.dispatchEvent({ type: "character:speak", agentId, text });
  const speech = () => game.inhabitants.map(({ state }) => state.speech);
  return { feed, game, speak, speech };
}

test("only the Character backed by the addressed Agent shows the line", () => {
  const { game, speak, speech } = startGame();
  expect(speak("orin", "Ready.")).toBe(true);
  game.advance(16);
  expect(speech()).toEqual([null, "Ready.", null, null, null]);
});

test("queued speech waits for the walk and the previous bubble to clear", () => {
  const { feed, game, speak, speech } = startGame();
  feed.dispatchEvent({
    type: "character:move",
    moveId: "walk-to-chair",
    agentId: "mira",
    x: 49,
    y: 79,
    sitOnArrival: true,
  });
  speak("mira", "First.");
  speak("mira", "Second.");

  game.advance(500);
  expect(game.newsReader.state.activity).toBe("walking");
  expect(speech()[0]).toBeNull();
  game.advance(6_000);
  expect(game.newsReader.state.activity).toBe("seated");

  game.advance(16);
  expect(speech()[0]).toBe("First.");
  game.advance(500);
  expect(speech()[0]).toBe("First.");
  game.advance(3_000);
  expect(speech()[0]).toBeNull();
  game.advance(16);
  expect(speech()[0]).toBe("Second.");
});

test("different Characters can show speech at the same time", () => {
  const { game, speak, speech } = startGame();
  speak("mira", "Hello.");
  game.advance(16);
  speak("sable", "Hi.");
  game.advance(16);
  expect(speech()).toEqual(["Hello.", null, "Hi.", null, null]);
});
