import { expect, test } from "@playwright/test";
import { worldSize } from "../src/game/building/building";
import {
  areasOverlap,
  defaultFillerSpecs,
  drivewayRoad,
  mergeFillerRoads,
  placeFillerAreas,
  reservedCityAreas,
} from "../src/game/building/filler-layout";

test("places filler areas in open space outside all reserved city areas and each other", () => {
  const reserved = reservedCityAreas();
  const layout = placeFillerAreas(defaultFillerSpecs, reserved);

  expect(layout.areas).toHaveLength(2);
  expect(layout.areas.map((placed) => placed.spec.id)).toEqual([
    "utility-yard",
    "civic-plaza",
  ]);

  for (const placed of layout.areas) {
    expect(placed.area.x).toBeGreaterThanOrEqual(0);
    expect(placed.area.y).toBeGreaterThanOrEqual(0);
    expect(placed.area.x + placed.area.width).toBeLessThanOrEqual(
      worldSize.width,
    );
    expect(placed.area.y + placed.area.height).toBeLessThanOrEqual(
      worldSize.height,
    );

    for (const area of reserved) {
      expect(areasOverlap(placed.area, area)).toBe(false);
    }
  }

  for (let i = 0; i < layout.areas.length; i++) {
    for (let j = i + 1; j < layout.areas.length; j++) {
      expect(areasOverlap(layout.areas[i].area, layout.areas[j].area)).toBe(
        false,
      );
    }
  }
});

test("merges shared horizontal lane to the driveway and connects each filler via a vertical spur", () => {
  const reserved = reservedCityAreas();
  const layout = placeFillerAreas(defaultFillerSpecs, reserved);

  const horizontalLanes = layout.roads.filter(
    (road) => road.orientation === "horizontal",
  );
  const verticalSpurs = layout.roads.filter(
    (road) => road.orientation === "vertical",
  );

  // Overlapping collinear horizontal lanes merge into a single shared lane.
  expect(horizontalLanes).toHaveLength(1);
  expect(verticalSpurs).toHaveLength(layout.areas.length);

  const sharedLane = horizontalLanes[0];
  expect(sharedLane.junction).toBe("east-driveway");
  expect(sharedLane.area.x + sharedLane.area.width).toBe(drivewayRoad.x);
  expect(sharedLane.area.x).toBe(
    Math.min(...verticalSpurs.map((spur) => spur.area.x)),
  );

  for (const placed of layout.areas) {
    const spur = verticalSpurs.find(
      (candidate) =>
        candidate.area.x < placed.gateX &&
        candidate.area.x + candidate.area.width > placed.gateX,
    );
    expect(spur).toBeDefined();
    if (!spur) continue;

    expect(spur.junction).toBe("south-spur");
    expect(spur.area.y).toBe(sharedLane.area.y + sharedLane.area.height);
    expect(spur.area.y + spur.area.height).toBe(placed.area.y);
  }

  for (const segment of layout.roads) {
    for (const placed of layout.areas) {
      expect(areasOverlap(segment.area, placed.area)).toBe(false);
    }
    for (const area of reserved) {
      expect(areasOverlap(segment.area, area)).toBe(false);
    }
  }
});

test("mergeFillerRoads combines overlapping horizontal segments and keeps horizontals before verticals", () => {
  const merged = mergeFillerRoads([
    {
      area: { x: 246, y: 280, width: 103, height: 24 },
      orientation: "horizontal",
      junction: "east-driveway",
    },
    {
      area: { x: 86, y: 304, width: 20, height: 12 },
      orientation: "vertical",
      junction: "south-spur",
    },
    {
      area: { x: 86, y: 280, width: 263, height: 24 },
      orientation: "horizontal",
      junction: "east-driveway",
    },
  ]);

  expect(merged).toEqual([
    {
      area: { x: 86, y: 280, width: 263, height: 24 },
      orientation: "horizontal",
      junction: "east-driveway",
    },
    {
      area: { x: 86, y: 304, width: 20, height: 12 },
      orientation: "vertical",
      junction: "south-spur",
    },
  ]);
});
