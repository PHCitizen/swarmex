import { expect, test } from "@playwright/test";

// Match the floor aspect ratio so the canvas-relative landmark samples need no offsets.
test.use({ viewport: { width: 800, height: 568 } });

test("opens the floor with all three Characters at the Frontdesk without a backend", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) =>
    ["document", "script", "stylesheet"].includes(
      route.request().resourceType(),
    )
      ? route.continue()
      : route.abort(),
  );

  await page.goto("/");
  const canvas = page
    .getByRole("region", { name: "Building floor" })
    .locator("canvas");
  await expect(canvas).toBeVisible();

  // Look for landmark and uniform colors in broad regions, not exact pixels.
  await expect
    .poll(() =>
      canvas.evaluate((floor: HTMLCanvasElement) => {
        const context = floor.getContext("2d");
        if (!context) return null;
        const sample = (
          left: number,
          top: number,
          right: number,
          bottom: number,
        ) =>
          context.getImageData(
            Math.floor(floor.width * left),
            Math.floor(floor.height * top),
            Math.ceil(floor.width * (right - left)),
            Math.ceil(floor.height * (bottom - top)),
          ).data;

        const hasColor = (
          pixels: Uint8ClampedArray,
          matches: (r: number, g: number, b: number) => boolean,
        ) => {
          let colored = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            if (matches(pixels[i], pixels[i + 1], pixels[i + 2])) colored++;
          }
          return colored > (pixels.length / 4) * 0.05;
        };
        const gold = (r: number, g: number, b: number) =>
          r > 220 && g > 145 && b < 125;
        const steelTrim = (r: number, g: number, b: number) =>
          r > 115 && g > 145 && b > 150;
        return {
          councilTable: hasColor(
            sample(0.19, 0.24, 0.245, 0.31),
            (r, g, b) => g > r + 60 && b > r + 55,
          ),
          vaultGold: hasColor(sample(0.076, 0.706, 0.132, 0.84), gold),
          frontdeskCoins: hasColor(sample(0.209, 0.66, 0.263, 0.69), gold),
          upperConstructionSite: hasColor(
            sample(0.55, 0.175, 0.61, 0.25),
            gold,
          ),
          lowerConstructionSite: hasColor(
            sample(0.55, 0.685, 0.61, 0.76),
            gold,
          ),
          driveway: hasColor(sample(0.913, 0.1, 0.943, 0.15), steelTrim),
          entrance: hasColor(sample(0.854, 0.385, 0.9, 0.435), steelTrim),
          mira: hasColor(
            sample(0.27, 0.67, 0.33, 0.72),
            (r, g, b) => b > r + 65 && g > r + 30,
          ),
          orin: hasColor(
            sample(0.27, 0.76, 0.33, 0.81),
            (r, g, b) => r > g + 70 && b > g + 10,
          ),
          sable: hasColor(
            sample(0.27, 0.85, 0.33, 0.9),
            (r, g, b) => g > r + 65 && g > b + 25,
          ),
        };
      }),
    )
    .toEqual({
      councilTable: true,
      vaultGold: false,
      frontdeskCoins: true,
      upperConstructionSite: true,
      lowerConstructionSite: true,
      driveway: true,
      entrance: true,
      mira: true,
      orin: true,
      sable: true,
    });
  expect(errors).toEqual([]);
});
