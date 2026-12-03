import { expect, test } from "@playwright/test";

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

  // Sample regions rather than specific pixels. Each uniform has a distinct hue.
  await expect
    .poll(() =>
      canvas.evaluate((floor: HTMLCanvasElement) => {
        const context = floor.getContext("2d");
        if (!context) return [];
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
        return [
          hasColor(
            sample(0.27, 0.67, 0.33, 0.72),
            (r, g, b) => b > r + 65 && g > r + 30,
          ),
          hasColor(
            sample(0.27, 0.76, 0.33, 0.81),
            (r, g, b) => r > g + 70 && b > g + 10,
          ),
          hasColor(
            sample(0.27, 0.85, 0.33, 0.9),
            (r, g, b) => g > r + 65 && g > b + 25,
          ),
        ];
      }),
    )
    .toEqual([true, true, true]);
  expect(errors).toEqual([]);
});
