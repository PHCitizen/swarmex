import { expect, test } from "@playwright/test";
import { worldSize } from "../src/game/building/building";
import {
  areasOverlap,
  defaultFillerSpecs,
  drivewayRoad,
  lowerSouthDeliveryCorridor,
  placeFillerAreas,
  reservedBuildingAreas,
  reservedCityAreas,
} from "../src/game/building/filler-layout";
import { avenue, outletSlots } from "../src/game/news/city-layout";
import { outletArea } from "../src/game/news/news-city";
import { outletAppearance } from "../src/game/news/outlet-appearance";

test("places utility-yard and courier-lot in open space outside reserved areas and delivery corridor", () => {
  const reserved = reservedCityAreas();
  const layout = placeFillerAreas(defaultFillerSpecs);

  expect(layout.areas).toHaveLength(2);
  const utilityYard = layout.areas.find(
    (placed) => placed.spec.id === "utility-yard",
  );
  const courierLot = layout.areas.find(
    (placed) => placed.spec.id === "courier-lot",
  );
  expect(utilityYard).toBeDefined();
  expect(courierLot).toBeDefined();
  if (!utilityYard || !courierLot) return;

  for (const placed of [utilityYard, courierLot]) {
    expect(placed.area.x).toBeGreaterThanOrEqual(0);
    expect(placed.area.y).toBeGreaterThanOrEqual(0);
    expect(placed.area.x + placed.area.width).toBeLessThanOrEqual(
      worldSize.width,
    );
    expect(placed.area.y + placed.area.height).toBeLessThanOrEqual(
      worldSize.height,
    );

    expect(areasOverlap(placed.area, lowerSouthDeliveryCorridor)).toBe(false);
    for (const area of reserved) {
      expect(areasOverlap(placed.area, area)).toBe(false);
    }
  }

  expect(areasOverlap(utilityYard.area, courierLot.area)).toBe(false);

  // Courier Parking & Transit Lot sits in the South-East block.
  const southWestPlot5 = outletArea(
    { ...outletAppearance("Reserved", "south"), width: 85, depth: 120 },
    outletSlots[5],
  );
  const southEastPlot6 = outletArea(
    { ...outletAppearance("Reserved", "south"), width: 85, depth: 120 },
    outletSlots[6],
  );
  expect(courierLot.area.x).toBeGreaterThanOrEqual(
    drivewayRoad.x + drivewayRoad.width,
  );
  expect(courierLot.area.x).toBeGreaterThan(
    southWestPlot5.x + southWestPlot5.width,
  );
  expect(courierLot.area.y).toBeGreaterThan(avenue.y + avenue.height);
  expect(courierLot.area.y).toBeGreaterThan(
    southEastPlot6.y + southEastPlot6.height,
  );
});

test("connects utility-yard and courier-lot cleanly to the driveway without overlapping buildings or plots", () => {
  const reservedBuildings = reservedBuildingAreas();
  const layout = placeFillerAreas(defaultFillerSpecs, reservedBuildings);

  const utilityYard = layout.areas.find(
    (placed) => placed.spec.id === "utility-yard",
  );
  const courierLot = layout.areas.find(
    (placed) => placed.spec.id === "courier-lot",
  );
  expect(utilityYard).toBeDefined();
  expect(courierLot).toBeDefined();
  if (!utilityYard || !courierLot) return;

  const westLane = layout.roads.find(
    (road) =>
      road.orientation === "horizontal" && road.junction === "east-driveway",
  );
  const eastLane = layout.roads.find(
    (road) =>
      road.orientation === "horizontal" && road.junction === "west-driveway",
  );
  const verticalSpurs = layout.roads.filter(
    (road) => road.orientation === "vertical",
  );

  expect(westLane).toBeDefined();
  expect(eastLane).toBeDefined();
  expect(verticalSpurs).toHaveLength(2);
  if (!westLane || !eastLane) return;

  // West feeder joins the west edge of the driveway.
  expect(westLane.area.x + westLane.area.width).toBe(drivewayRoad.x);
  // East feeder joins the east edge of the driveway (393).
  expect(eastLane.area.x).toBe(drivewayRoad.x + drivewayRoad.width);
  expect(eastLane.area.x).toBe(393);

  for (const [lane, target] of [
    [westLane, utilityYard],
    [eastLane, courierLot],
  ] as const) {
    const spur = verticalSpurs.find(
      (candidate) =>
        candidate.area.x < target.gateX &&
        candidate.area.x + candidate.area.width > target.gateX,
    );
    expect(spur).toBeDefined();
    if (!spur) continue;

    expect(spur.area.y).toBe(lane.area.y + lane.area.height);
    expect(spur.area.y + spur.area.height).toBe(target.area.y);
  }

  for (const segment of layout.roads) {
    expect(areasOverlap(segment.area, utilityYard.area)).toBe(false);
    expect(areasOverlap(segment.area, courierLot.area)).toBe(false);
    for (const area of reservedBuildings) {
      expect(areasOverlap(segment.area, area)).toBe(false);
    }
  }
});
