import { expect, test } from "@playwright/test";
import { marketDeliveryRoute } from "../src/game/market/market-route";

test("CoinGecko uses right-hand lanes on the driveway and Coin Park road", () => {
  const points = marketDeliveryRoute.waypoints;
  let northbound = false;
  let southbound = false;
  let westbound = false;
  let eastbound = false;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    // Driveway spans x=349..393: northbound uses x=382,
    // southbound x=360, on opposite sides of the x=371 divider.
    if (from.x === to.x && from.x >= 349 && from.x <= 393) {
      if (to.y < from.y) {
        expect(from.x).toBe(382);
        northbound = true;
      } else if (to.y > from.y) {
        expect(from.x).toBe(360);
        southbound = true;
      }
    }
    // Park road spans y=-16..8, with its center line at y=-4.
    if (from.y === to.y && from.y >= -16 && from.y <= 8) {
      if (to.x < from.x) {
        expect(from.y).toBe(-10);
        westbound = true;
      } else if (to.x > from.x) {
        expect(from.y).toBe(2);
        eastbound = true;
      }
    }
  }
  expect({ northbound, southbound, westbound, eastbound }).toEqual({
    northbound: true,
    southbound: true,
    westbound: true,
    eastbound: true,
  });
});
