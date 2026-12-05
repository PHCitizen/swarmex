import { expect, test } from "@playwright/test";
import { buildingBounds } from "../src/game/building/building";
import {
  areasOverlap,
  defaultFillerSpecs,
  placeFillerAreas,
  reservedCityAreas,
} from "../src/game/building/filler-layout";
import {
  fitGpuFarmSign,
  gpuFarmBounds,
  gpuFarmName,
  solarFarmBounds,
  solarFarmTelemetry,
  solarSpectrumSegments,
  solarSupplyRange,
  supplySpectrumColor,
} from "../src/game/building/gpu-farm";
import { pixelLettering } from "../src/game/building/pixel-lettering";
import {
  initialViewBounds,
  worldBounds,
} from "../src/game/building/world-layout";

test("gpuFarmName extracts only the second-level domain and sanitizes glyphs", () => {
  const cases: readonly [string, string][] = [
    ["https://api.openai.com/v1", "OPENAI GPU FARM"],
    ["https://openrouter.ai/api/v1", "OPENROUTER GPU FARM"],
    ["https://generativelanguage.googleapis.com/v1beta", "GOOGLEAPIS GPU FARM"],
    ["http://localhost:11434/v1", "LOCALHOST GPU FARM"],
    ["http://127.0.0.1:8080/v1", "GPU FARM"],
    ["http://[::1]:11434/v1", "GPU FARM"],
    ["https://api.my-gpu-host.com/v1", "MY GPU HOST GPU FARM"],
    ["https://---.com/v1", "GPU FARM"],
    ["", "GPU FARM"],
    ["   ", "GPU FARM"],
    ["not-a-url", "GPU FARM"],
    ["ftp://api.openai.com/v1", "GPU FARM"],
  ];

  for (const [baseUrl, expected] of cases) {
    const name = gpuFarmName(baseUrl);
    expect(name).toBe(expected);
    expect(pixelLettering(name, 1).length).toBeGreaterThan(0);
  }
});

test("fitGpuFarmSign clips long provider names safely within the plaque width", () => {
  const maxWidth = 134;
  for (const baseUrl of [
    "https://api.openai.com/v1",
    "https://openrouter.ai/api/v1",
    "https://extremelylongproviderdomainnameexample.com/v1",
  ]) {
    const sign = fitGpuFarmSign(gpuFarmName(baseUrl), maxWidth);
    expect(sign.width).toBeLessThanOrEqual(maxWidth);
    const pixels = pixelLettering(sign.text, sign.size);
    expect(
      Math.max(...pixels.map((pixel) => pixel.x + pixel.size)),
    ).toBeLessThanOrEqual(maxWidth);
  }
});

test("gpuFarmBounds and solarFarmBounds sit west of buildingBounds inside worldBounds and are reserved from fillers", () => {
  expect(gpuFarmBounds.x).toBeGreaterThanOrEqual(worldBounds.x);
  expect(gpuFarmBounds.x + gpuFarmBounds.width).toBeLessThan(buildingBounds.x);
  expect(areasOverlap(gpuFarmBounds, buildingBounds)).toBe(false);

  expect(solarFarmBounds.x).toBe(gpuFarmBounds.x);
  expect(solarFarmBounds.y).toBeGreaterThan(
    gpuFarmBounds.y + gpuFarmBounds.height,
  );
  expect(solarFarmBounds.y + solarFarmBounds.height).toBeLessThanOrEqual(
    worldBounds.y + worldBounds.height,
  );
  expect(areasOverlap(solarFarmBounds, gpuFarmBounds)).toBe(false);
  expect(areasOverlap(solarFarmBounds, buildingBounds)).toBe(false);

  const layout = placeFillerAreas(
    defaultFillerSpecs,
    reservedCityAreas(),
    worldBounds,
  );
  for (const area of layout.areas) {
    expect(areasOverlap(gpuFarmBounds, area.area)).toBe(false);
    expect(areasOverlap(solarFarmBounds, area.area)).toBe(false);
  }
  for (const road of layout.roads) {
    expect(areasOverlap(gpuFarmBounds, road.area)).toBe(false);
    expect(areasOverlap(solarFarmBounds, road.area)).toBe(false);
  }
});

function rgbChannels(hex: number) {
  return {
    r: (hex >> 16) & 0xff,
    g: (hex >> 8) & 0xff,
    b: hex & 0xff,
  };
}

test("supplySpectrumColor transitions smoothly from red at low supply through amber to green at high supply", () => {
  const low = rgbChannels(supplySpectrumColor(0));
  const mid = rgbChannels(supplySpectrumColor(0.5));
  const high = rgbChannels(supplySpectrumColor(1));

  expect(low.r).toBeGreaterThan(low.g * 2);
  expect(mid.r).toBeGreaterThan(200);
  expect(mid.g).toBeGreaterThan(150);
  expect(high.g).toBeGreaterThan(high.r * 2);

  // Clamps out-of-range ratios cleanly.
  expect(supplySpectrumColor(-0.5)).toBe(supplySpectrumColor(0));
  expect(supplySpectrumColor(1.5)).toBe(supplySpectrumColor(1));
});

test("solarSpectrumSegments maps supply ratio to lit red-to-green gauge segments and an active edge marker", () => {
  const empty = solarSpectrumSegments(0, 20);
  expect(empty).toHaveLength(20);
  expect(empty.every((segment) => !segment.lit && !segment.activeEdge)).toBe(
    true,
  );

  const half = solarSpectrumSegments(0.5, 20);
  expect(half.filter((segment) => segment.lit)).toHaveLength(10);
  expect(half[9].lit).toBe(true);
  expect(half[9].activeEdge).toBe(true);
  expect(half[10].lit).toBe(false);
  expect(rgbChannels(half[0].color).r).toBeGreaterThan(
    rgbChannels(half[0].color).g,
  );
  expect(rgbChannels(half[19].color).g).toBeGreaterThan(
    rgbChannels(half[19].color).r,
  );

  const full = solarSpectrumSegments(1, 20);
  expect(full.every((segment) => segment.lit)).toBe(true);
  expect(full[19].activeEdge).toBe(true);
});

test("solarFarmTelemetry produces variable KWH readings and valid pixel lettering across a full cycle", () => {
  const samples = Array.from({ length: 24 }, (_, step) =>
    solarFarmTelemetry(step * 1000),
  );
  const kwhValues = samples.map((sample) => sample.kwh);
  const minSample = Math.min(...kwhValues);
  const maxSample = Math.max(...kwhValues);

  expect(minSample).toBeGreaterThanOrEqual(solarSupplyRange.minKwh);
  expect(maxSample).toBeLessThanOrEqual(solarSupplyRange.maxKwh);
  // Sweeps across both low (red/amber) and high (green) supply regimes.
  expect(maxSample - minSample).toBeGreaterThan(120);

  for (const sample of samples) {
    expect(sample.kwhLabel).toBe(`${sample.kwh} KWH`);
    expect(pixelLettering(sample.kwhLabel, 1).length).toBeGreaterThan(0);
    expect(sample.trackerTilt).toBeGreaterThanOrEqual(-1);
    expect(sample.trackerTilt).toBeLessThanOrEqual(1);
    expect(sample.activitySpeed).toBeGreaterThan(0);
  }
});

test("renders the Solar Farm in browser with an active red-to-green spectrum bar and animating parts", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (
      url.startsWith("http://127.0.0.1") ||
      url.startsWith("http://localhost")
    ) {
      return route.continue();
    }
    return route.abort();
  });

  await page.goto("/");
  const canvas = page
    .getByRole("region", { name: "Building floor" })
    .locator("canvas");
  await expect(canvas).toBeVisible();

  const snapshotSolarRegion = () =>
    canvas.evaluate(
      (
        floor: HTMLCanvasElement,
        arg: {
          bounds: { x: number; y: number; width: number; height: number };
          solar: { x: number; y: number; width: number; height: number };
        },
      ) => {
        const context = floor.getContext("2d");
        if (!context) return null;
        const scale = Math.min(
          floor.width / arg.bounds.width,
          floor.height / arg.bounds.height,
        );
        const fitX = (floor.width - arg.bounds.width * scale) / 2;
        const fitY = (floor.height - arg.bounds.height * scale) / 2;
        const sx = Math.floor(fitX + (arg.solar.x - arg.bounds.x) * scale);
        const sy = Math.floor(fitY + (arg.solar.y - arg.bounds.y) * scale);
        const sw = Math.max(1, Math.ceil(arg.solar.width * scale));
        const sh = Math.max(1, Math.ceil(arg.solar.height * scale));
        const data = context.getImageData(sx, sy, sw, sh).data;

        let hasRedSpectrum = false;
        let hasGreenSpectrum = false;
        const samples: number[] = [];
        for (let i = 0; i < data.length; i += 16) {
          samples.push(data[i], data[i + 1], data[i + 2]);
        }

        // Sample the south spectrum bar region specifically for red & green hues.
        const barY = Math.floor(
          fitY + (arg.solar.y + 98 - arg.bounds.y) * scale,
        );
        const barX = Math.floor(
          fitX + (arg.solar.x + 12 - arg.bounds.x) * scale,
        );
        const barW = Math.max(1, Math.ceil(132 * scale));
        const barH = Math.max(1, Math.ceil(6 * scale));
        const barData = context.getImageData(barX, barY, barW, barH).data;
        for (let i = 0; i < barData.length; i += 4) {
          const r = barData[i];
          const g = barData[i + 1];
          const b = barData[i + 2];
          if (r > 150 && r > g + 50 && b < 120) hasRedSpectrum = true;
          if (g > 150 && g > r + 50) hasGreenSpectrum = true;
        }

        return { hasRedSpectrum, hasGreenSpectrum, samples };
      },
      { bounds: initialViewBounds, solar: solarFarmBounds },
    );

  let initialSnapshot: NonNullable<
    Awaited<ReturnType<typeof snapshotSolarRegion>>
  > | null = null;

  await expect
    .poll(async () => {
      const snap = await snapshotSolarRegion();
      if (!snap || !snap.hasRedSpectrum || !snap.hasGreenSpectrum) return false;
      initialSnapshot = snap;
      return true;
    })
    .toBe(true);

  // Confirm animation advances pixels inside the Solar Farm compound over time.
  await expect
    .poll(async () => {
      const next = await snapshotSolarRegion();
      if (!next || !initialSnapshot) return false;
      return next.samples.some(
        (value, index) => value !== initialSnapshot?.samples[index],
      );
    })
    .toBe(true);

  expect(errors).toEqual([]);
});
