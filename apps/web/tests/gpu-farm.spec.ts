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
} from "../src/game/building/gpu-farm";
import { pixelLettering } from "../src/game/building/pixel-lettering";
import { worldBounds } from "../src/game/building/world-layout";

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
