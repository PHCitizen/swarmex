import { expect, test } from "@playwright/test";
import { initialViewBounds } from "../src/game/building/world-layout";

// Match the initial composition so canvas samples map directly to world units.
test.use({ viewport: { width: 1232, height: 616 } });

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
  // Each region is given in floor/world units and scaled to the canvas.
  await expect
    .poll(() =>
      canvas.evaluate(
        (
          floor: HTMLCanvasElement,
          size: { x: number; y: number; width: number; height: number },
        ) => {
          const context = floor.getContext("2d");
          if (!context) return null;
          const sample = (
            x: number,
            y: number,
            width: number,
            height: number,
          ) =>
            context.getImageData(
              Math.floor((floor.width * (x - size.x)) / size.width),
              Math.floor((floor.height * (y - size.y)) / size.height),
              Math.ceil((floor.width * width) / size.width),
              Math.ceil((floor.height * height) / size.height),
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
          // The driveway shares the News District avenue's steel curbs.
          const roadCurb = (r: number, g: number, b: number) =>
            r > 60 && r < 110 && g > 85 && g < 135 && b > 95 && b < 145;
          return {
            councilTable: hasColor(
              sample(76, 68, 22, 20),
              (r, g, b) => g > r + 60 && b > r + 55,
            ),
            vaultGold: hasColor(sample(30, 200, 23, 38), gold),
            frontdeskCoins: hasColor(sample(84, 187, 21, 9), gold),
            upperConstructionSite: hasColor(sample(220, 50, 24, 21), gold),
            lowerConstructionSite: hasColor(sample(220, 194, 24, 22), gold),
            driveway: hasColor(sample(349, 20, 44, 60), roadCurb),
            entrance: hasColor(sample(333, 109, 12, 14), steelTrim),
            mira: hasColor(
              sample(108, 190, 24, 14),
              (r, g, b) => b > r + 65 && g > r + 30,
            ),
            orin: hasColor(
              sample(108, 216, 24, 14),
              (r, g, b) => r > g + 70 && b > g + 10,
            ),
            sable: hasColor(
              sample(108, 241, 24, 14),
              (r, g, b) => g > r + 65 && g > b + 25,
            ),
          };
        },
        initialViewBounds,
      ),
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
