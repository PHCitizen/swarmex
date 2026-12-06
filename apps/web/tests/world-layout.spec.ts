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
import { coinParkBounds, coinParkRoad } from "../src/game/building/coin-park";
import { fittedFloorView, floorPointAt } from "../src/game/building/floor-view";
import { gpuFarmBounds, solarFarmBounds } from "../src/game/building/gpu-farm";
import {
  initialViewBounds,
  newsRoad,
  newsRoadInView,
  swapStationVisible,
  worldBounds,
} from "../src/game/building/world-layout";
import { cityBlockAreas } from "../src/game/districts/district-blocks";
import { fairBounds } from "../src/game/fair/fair-layout";
import {
  avenue,
  deliveryRoute,
  outletSlots,
} from "../src/game/news/city-layout";
import { outletArea } from "../src/game/news/news-city";
import { outletAppearance } from "../src/game/news/outlet-appearance";
import { parkAttractions } from "../src/game/park/park-layout";

test("the restored machine shares the world with the merged News District", () => {
  expect(swapStationVisible).toBe(true);
  expect(newsRoad).toBe(avenue);
  // The fitted view is the whole city; panning may only reveal a padding ring.
  expect(initialViewBounds).toEqual({
    x: -190,
    y: -260,
    width: 990,
    height: 724,
  });
  expect(worldBounds).toEqual({ x: -200, y: -270, width: 1010, height: 744 });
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

test("the fitted overview frames the whole city, edge to edge", () => {
  expect(floorPointAt(fittedFloorView, { x: 0, y: 0 })).toEqual({
    x: initialViewBounds.x,
    y: initialViewBounds.y,
  });
  expect(floorPointAt(fittedFloorView, { x: 1, y: 1 })).toEqual({
    x: initialViewBounds.x + initialViewBounds.width,
    y: initialViewBounds.y + initialViewBounds.height,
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

test("the avenue reaches the city border but never runs past it", () => {
  // The road stops at the fitted frame, not at the padding ring beyond it.
  const border = initialViewBounds.x + initialViewBounds.width;
  for (const view of [
    { x: 0, width: 800 },
    { x: -400, width: 1800 },
    { x: 600, width: 1400 },
    { x: 600, width: 200 },
  ]) {
    const extent = newsRoadInView(view);
    expect(extent.x).toBe(avenue.x);
    expect(extent.x + extent.width).toBeLessThanOrEqual(border);
    expect(extent.y).toBe(avenue.y);
    expect(extent.height).toBe(avenue.height);
  }
  // A view wider than the city still fills the frame up to the border.
  const wide = newsRoadInView({ x: -400, width: 1800 });
  expect(wide.x + wide.width).toBe(border);
});

test("the fitted view frames every district the city draws", () => {
  const drawn: readonly Area[] = [
    buildingBounds,
    coinParkBounds,
    coinParkRoad,
    gpuFarmBounds,
    solarFarmBounds,
    swapStation,
    fairBounds,
    ...parkAttractions.map((attraction) => attraction.area),
    ...cityBlockAreas,
  ];
  for (const area of drawn) {
    expect(area.x, JSON.stringify(area)).toBeGreaterThanOrEqual(
      initialViewBounds.x,
    );
    expect(area.y, JSON.stringify(area)).toBeGreaterThanOrEqual(
      initialViewBounds.y,
    );
    expect(area.x + area.width, JSON.stringify(area)).toBeLessThanOrEqual(
      initialViewBounds.x + initialViewBounds.width,
    );
    expect(area.y + area.height, JSON.stringify(area)).toBeLessThanOrEqual(
      initialViewBounds.y + initialViewBounds.height,
    );
  }
});
