import { expect, test } from "@playwright/test";
import { AppEvent } from "../src/app-event";
import { Game } from "../src/game/game";

test("simultaneous news and CoinGecko deliveries never overlap and all finish", () => {
  const events = new AppEvent();
  const game = new Game();
  const stop = game.connect(events);
  let delivered = 0;
  events.addEventListener("news:delivered", () => delivered++);
  events.dispatchEvent({ type: "market:requested", provider: "coingecko" });
  game.advance(500);
  for (let index = 0; index < 8; index++) {
    events.dispatchEvent({
      type: "news:item",
      sourceUrl: `https://news.example/${index % 7}`,
      sourceDisplayName: `News ${index % 7}`,
      identity: String(index),
      title: "Headline",
      cursor: index + 1,
    });
    if (index > 0) {
      events.dispatchEvent({ type: "market:requested", provider: "coingecko" });
    }
  }
  let sharedRoad = false;
  let sameOutletFollowed = false;
  let firstCollision: number | undefined;
  for (let elapsed = 0; elapsed < 240_000; elapsed += 50) {
    game.advance(50);
    const newsCars = game.news.vehicles.filter((car) => !car.waiting);
    const marketCars = game.market.snapshot.vehicles.filter(
      (car) => !car.waiting,
    );
    if (newsCars.length && marketCars.length) sharedRoad = true;
    if (marketCars.length > 1) sameOutletFollowed = true;
    const cars = [...newsCars, ...marketCars];
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const overlaps =
          Math.abs(a.position.x - b.position.x) < 20 &&
          Math.abs(a.position.y - b.position.y) < 20;
        if (overlaps) firstCollision ??= elapsed;
      }
    }
  }
  expect(firstCollision, "first frame with an overlap").toBeUndefined();
  expect(sharedRoad).toBe(true);
  expect(sameOutletFollowed).toBe(true);
  expect(delivered).toBe(8);
  expect(game.news.vehicles).toHaveLength(0);
  expect(game.market.snapshot.vehicles).toHaveLength(0);
  stop();
});

test("a visible Delivery Vehicle stops behind the car at the Mailbox and then resumes", () => {
  const events = new AppEvent();
  const game = new Game();
  const stop = game.connect(events);
  for (let index = 0; index < 2; index++) {
    events.dispatchEvent({
      type: "news:item",
      sourceUrl: "https://news.example",
      sourceDisplayName: "Lantern Wire",
      identity: String(index),
      title: "Headline",
      cursor: index + 1,
    });
  }

  let stoppedAt: number | undefined;
  let previousX: number | undefined;
  let resumed = false;
  for (let elapsed = 0; elapsed < 20_000; elapsed += 50) {
    game.advance(50);
    const [leader, follower] = game.news.vehicles;
    if (!follower || follower.waiting) continue;
    const x = follower.position.x;
    if (leader.delivering && follower.heading.x === -1 && x === previousX) {
      stoppedAt = x;
    }
    if (stoppedAt !== undefined && x < stoppedAt) {
      resumed = true;
      break;
    }
    previousX = x;
  }
  expect(stoppedAt).toBeDefined();
  expect(resumed).toBe(true);
  stop();
});
