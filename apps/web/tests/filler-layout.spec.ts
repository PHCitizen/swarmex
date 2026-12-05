import { expect, test } from "@playwright/test";
import { worldSize } from "../src/game/building/building";
import {
  areasOverlap,
  defaultFillerSpecs,
  drivewayRoad,
  placeFillerAreas,
  reservedCityAreas,
} from "../src/game/building/filler-layout";

test("places filler building 1 in open space outside all reserved city areas", () => {
  const reserved = reservedCityAreas();
  const layout = placeFillerAreas(defaultFillerSpecs, reserved);

  expect(layout.areas).toHaveLength(1);
  const utilityYard = layout.areas[0];
  expect(utilityYard.spec.id).toBe("utility-yard");
  expect(utilityYard.area.x).toBeGreaterThanOrEqual(0);
  expect(utilityYard.area.y).toBeGreaterThanOrEqual(0);
  expect(utilityYard.area.x + utilityYard.area.width).toBeLessThanOrEqual(
    worldSize.width,
  );
  expect(utilityYard.area.y + utilityYard.area.height).toBeLessThanOrEqual(
    worldSize.height,
  );

  for (const area of reserved) {
    expect(areasOverlap(utilityYard.area, area)).toBe(false);
  }
});

test("connects filler building 1 to the driveway without overlapping reserved areas or the building", () => {
  const reserved = reservedCityAreas();
  const layout = placeFillerAreas(defaultFillerSpecs, reserved);
  const utilityYard = layout.areas[0];

  const horizontalLane = layout.roads.find(
    (road) => road.orientation === "horizontal",
  );
  const verticalSpur = layout.roads.find(
    (road) => road.orientation === "vertical",
  );

  expect(horizontalLane).toBeDefined();
  expect(verticalSpur).toBeDefined();
  if (!horizontalLane || !verticalSpur) return;

  // Horizontal lane joins the west edge of the driveway.
  expect(horizontalLane.area.x + horizontalLane.area.width).toBe(
    drivewayRoad.x,
  );
  // Vertical spur connects the horizontal lane directly to the filler building's top edge.
  expect(verticalSpur.area.y).toBe(
    horizontalLane.area.y + horizontalLane.area.height,
  );
  expect(verticalSpur.area.y + verticalSpur.area.height).toBe(
    utilityYard.area.y,
  );
  expect(verticalSpur.area.x).toBeLessThan(utilityYard.gateX);
  expect(verticalSpur.area.x + verticalSpur.area.width).toBeGreaterThan(
    utilityYard.gateX,
  );

  for (const segment of layout.roads) {
    expect(areasOverlap(segment.area, utilityYard.area)).toBe(false);
    for (const area of reserved) {
      expect(areasOverlap(segment.area, area)).toBe(false);
    }
  }
});
