import { expect, test } from "@playwright/test";
import { initialViewBounds } from "../src/game/building/world-layout";

test.use({
  viewport: {
    width: initialViewBounds.width * 2,
    height: initialViewBounds.height * 2,
  },
});

test("an actual browser price request renders a green car travelling to Coin Park and back", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let requests = 0;
  await page.route("https://api.coingecko.com/**", async (route) => {
    requests++;
    await route.fulfill({
      json: {
        bitcoin: { usd: 90000 },
        ethereum: { usd: 3000 },
        "hedera-hashgraph": { usd: 0.1 },
      },
    });
  });
  await page.route("**/api/news/**", (route) => route.abort());
  await page.goto("/");
  const canvas = page
    .getByRole("region", { name: "Building floor" })
    .locator("canvas");
  await expect(canvas).toBeVisible();
  await expect.poll(() => requests).toBe(1);

  // Sample the rendered bright-green body, not a synthetic event or test-only
  // game instance. Convert its center back to world coordinates.
  const car = () =>
    canvas.evaluate((element: HTMLCanvasElement, bounds) => {
      const context = element.getContext("2d");
      if (!context) return null;
      const { data } = context.getImageData(
        0,
        0,
        element.width,
        element.height,
      );
      let count = 0;
      let totalX = 0;
      let totalY = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] !== 156 || data[i + 1] !== 255 || data[i + 2] !== 57)
          continue;
        count++;
        totalX += (i / 4) % element.width;
        totalY += Math.floor(i / 4 / element.width);
      }
      return count
        ? {
            x: bounds.x + (totalX / count / element.width) * bounds.width,
            y: bounds.y + (totalY / count / element.height) * bounds.height,
          }
        : null;
    }, initialViewBounds);

  await expect
    .poll(async () => (await car())?.x, { timeout: 5_000 })
    .toBeGreaterThan(550);
  await page.screenshot({ path: testInfo.outputPath("coingecko-car.png") });
  await expect
    .poll(async () => (await car())?.x, { timeout: 10_000 })
    .toBeLessThan(200);
  await expect
    .poll(async () => (await car())?.y, { timeout: 5_000 })
    .toBeLessThan(-55);
  await expect
    .poll(async () => (await car())?.x, { timeout: 10_000 })
    .toBeGreaterThan(550);
  await expect.poll(car, { timeout: 10_000 }).toBeNull();
  expect(requests).toBe(1);
  expect(errors).toEqual([]);
});
