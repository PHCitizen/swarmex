import { expect, test } from "@playwright/test";
import {
  type Area,
  areaContains,
  buildingBounds,
  type Position,
  swapDeliveryPoints,
  swapStation,
  worldSize,
} from "../src/game/building/building";
import { findFloorPath } from "../src/game/building/building-navigation";
import { fittedFloorView, floorPointAt } from "../src/game/building/floor-view";
import { gpuFarmBounds } from "../src/game/building/gpu-farm";
import {
  newsRoad,
  newsRoadInView,
  swapStationVisible,
  worldBounds,
} from "../src/game/building/world-layout";
import {
  avenue,
  deliveryRoute,
  outletSlots,
} from "../src/game/news/city-layout";
import { outletArea } from "../src/game/news/news-city";
import { outletAppearance } from "../src/game/news/outlet-appearance";

test("the restored machine shares the world with the merged News District", () => {
  expect(swapStationVisible).toBe(true);
  expect(newsRoad).toBe(avenue);
  expect(worldBounds).toEqual({ x: -190, y: -264, width: 990, height: 724 });
});

test("the GPU Farm sits entirely inside worldBounds and strictly left of the main building", () => {
  expect(gpuFarmBounds.x).toBeGreaterThanOrEqual(worldBounds.x);
  expect(gpuFarmBounds.y).toBeGreaterThanOrEqual(worldBounds.y);
  expect(gpuFarmBounds.x + gpuFarmBounds.width).toBeLessThanOrEqual(
    worldBounds.x + worldBounds.width,
  );
  expect(gpuFarmBounds.y + gpuFarmBounds.height).toBeLessThanOrEqual(
    worldBounds.y + worldBounds.height,
  );
  expect(gpuFarmBounds.x + gpuFarmBounds.width).toBeLessThan(buildingBounds.x);
});

test("the initial composition frames the Coin Park, main building, outlets, and station", () => {
  expect(floorPointAt(fittedFloorView, { x: 0, y: 0 })).toEqual({
    x: -180,
    y: -258,
  });
  expect(floorPointAt(fittedFloorView, { x: 1, y: 1 })).toEqual({
    x: 800,
    y: 432,
  });
  expect(buildingBounds.x + buildingBounds.width).toBeLessThan(worldSize.width);
  for (const slot of outletSlots) {
    expect(slot.centerX).toBeGreaterThan(avenue.x);
    expect(slot.centerX).toBeLessThan(worldSize.width);
  }
});

test("the restored station and courier route leave room for all eight maximum-size news outlets", () => {
  const plots: Area[] = outletSlots.map((slot) =>
    outletArea(
      {
        ...outletAppearance("Layout clearance", slot.side),
        width: 85,
        depth: slot.side === "north" ? 74 : 120,
      },
      slot,
    ),
  );
  for (const plot of plots) {
    const overlaps =
      swapStation.x < plot.x + plot.width &&
      swapStation.x + swapStation.width > plot.x &&
      swapStation.y < plot.y + plot.height &&
      swapStation.y + swapStation.height > plot.y;
    expect(overlaps).toBe(false);
  }
  for (const [start, end] of [
    [swapDeliveryPoints.courier, swapDeliveryPoints.counter],
    [swapDeliveryPoints.counter, swapDeliveryPoints.seat],
    [swapDeliveryPoints.seat, swapDeliveryPoints.courier],
  ]) {
    const route = findFloorPath(start, end);
    expect(route).not.toBeNull();
    let previous: Position = start;
    for (const next of route ?? []) {
      const distance =
        Math.abs(next.x - previous.x) + Math.abs(next.y - previous.y);
      for (let step = 0; step <= distance; step++) {
        const point = {
          x: previous.x + Math.sign(next.x - previous.x) * step,
          y: previous.y + Math.sign(next.y - previous.y) * step,
        };
        for (const plot of plots) {
          expect(
            areaContains(
              {
                x: plot.x - 12,
                y: plot.y - 4,
                width: plot.width + 24,
                height: plot.height + 8,
              },
              point,
            ),
          ).toBe(false);
        }
      }
      previous = next;
    }
  }
});

test("the station sits in the marked roadside area without blocking news deliveries", () => {
  expect(swapStation).toEqual({ x: 410, y: 140, width: 164, height: 100 });
  expect(swapStation.y - (avenue.y + avenue.height)).toBe(8);
  for (const slot of outletSlots) {
    const { waypoints } = deliveryRoute(slot);
    for (let i = 1; i < waypoints.length; i++) {
      const from = waypoints[i - 1];
      const to = waypoints[i];
      const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
      for (let step = 0; step <= length; step++) {
        expect(
          areaContains(swapStation, {
            x: from.x + Math.sign(to.x - from.x) * step,
            y: from.y + Math.sign(to.y - from.y) * step,
          }),
        ).toBe(false);
      }
    }
  }
});

test("the merged avenue continues past the right edge of fitted, panned, and zoomed views", () => {
  for (const view of [
    { x: 0, width: 800 },
    { x: -400, width: 1800 },
    { x: 600, width: 1400 },
    { x: 600, width: 200 },
  ]) {
    const extent = newsRoadInView(view);
    expect(extent.x).toBe(avenue.x);
    expect(extent.x + extent.width).toBeGreaterThan(view.x + view.width);
    expect(extent.y).toBe(avenue.y);
    expect(extent.height).toBe(avenue.height);
  }
});
