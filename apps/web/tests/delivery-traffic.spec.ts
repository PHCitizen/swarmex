import { expect, test } from "@playwright/test";
import { AppEvent } from "../src/app-event";
import { Game } from "../src/game/game";

test("simultaneous news and CoinGecko deliveries never overlap and all finish", () => {
  const events = new AppEvent();
  const game = new Game();
  const stop = game.connect(events);
  let delivered = 0;
  events.addEventListener("news:delivered", () => delivered++);
  for (let index = 0; index < 8; index++) {
    events.dispatchEvent({
      type: "news:item",
      sourceUrl: `https://news.example/${index % 2}`,
      sourceDisplayName: index % 2 ? "Lantern Wire" : "Moonberry Post",
      identity: String(index),
      title: "Headline",
      cursor: index + 1,
    });
    events.dispatchEvent({ type: "market:requested", provider: "coingecko" });
  }
  for (let elapsed = 0; elapsed < 240_000; elapsed += 50) {
    game.advance(50);
    const cars = [
      ...game.news.vehicles,
      ...game.market.snapshot.vehicles,
    ].filter((car) => !car.waiting);
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const overlaps =
          Math.abs(a.position.x - b.position.x) < 20 &&
          Math.abs(a.position.y - b.position.y) < 14;
        expect(overlaps, `cars overlap at ${elapsed}ms`).toBe(false);
      }
    }
  }
  expect(delivered).toBe(8);
  expect(game.news.vehicles).toHaveLength(0);
  expect(game.market.snapshot.vehicles).toHaveLength(0);
  stop();
});
