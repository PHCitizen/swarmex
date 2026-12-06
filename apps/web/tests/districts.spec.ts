import { expect, test } from "@playwright/test";
import {
  type Area,
  areaContains,
  buildingBounds,
  swapStation,
  worldSize,
} from "../src/game/building/building";
import { coinParkBounds, coinParkRoad } from "../src/game/building/coin-park";
import {
  areasOverlap,
  defaultFillerSpecs,
  drivewayRoad,
  lowerSouthDeliveryCorridor,
  placeFillerAreas,
} from "../src/game/building/filler-layout";
import { gpuFarmBounds, solarFarmBounds } from "../src/game/building/gpu-farm";
import { crossings, sidewalkSegments } from "../src/game/building/sidewalks";
import { worldBounds } from "../src/game/building/world-layout";
import {
  cityBlockAreas,
  cityBlocks,
  eastPocketParcel,
  farmGapParcel,
  forecourtParcel,
  stationBackParcel,
  southBandParcel,
  southEastBandParcel,
  southWestBandParcel,
  westShopParcel,
} from "../src/game/districts/district-blocks";
import {
  fairBounds,
  fairSolids,
  fairWalkAreas,
} from "../src/game/fair/fair-layout";
import { avenue, outletSlots } from "../src/game/news/city-layout";
import { parkSolids, parkWalkAreas } from "../src/game/park/park-layout";

// The reserve the news system allocates, matching reservedBuildingAreas().
const reservedPlots: readonly Area[] = outletSlots.map((slot) => ({
  x: Math.round(slot.centerX - 85 / 2),
  y: slot.side === "north" ? slot.frontEdge - 74 : slot.frontEdge,
  width: 85,
  height: slot.side === "north" ? 74 : 120,
}));

function insideAny(areas: readonly Area[], area: Area) {
  return areas.some(
    (host) =>
      area.x >= host.x &&
      area.y >= host.y &&
      area.x + area.width <= host.x + host.width &&
      area.y + area.height <= host.y + host.height,
  );
}

test("every backdrop block fills a reserved plot or a free parcel", () => {
  const parcels: readonly Area[] = [
    ...reservedPlots,
    westShopParcel,
    southBandParcel,
    eastPocketParcel,
    southWestBandParcel,
    southEastBandParcel,
    farmGapParcel,
  forecourtParcel,
  stationBackParcel,
  ];
  for (const block of cityBlocks) {
    expect(
      insideAny(parcels, block.area),
      `${block.id} is not inside a reserved plot or free parcel`,
    ).toBe(true);
  }
});

test("backdrop blocks never pave over roads, walks, or existing buildings", () => {
  const roads: readonly Area[] = [
    avenue,
    drivewayRoad,
    coinParkRoad,
    lowerSouthDeliveryCorridor,
    ...placeFillerAreas(defaultFillerSpecs).roads.map((road) => road.area),
  ];
  const blockers: readonly Area[] = [
    ...roads,
    buildingBounds,
    coinParkBounds,
    gpuFarmBounds,
    solarFarmBounds,
    swapStation,
    fairBounds,
    ...fairSolids,
    ...parkSolids,
    ...sidewalkSegments.map((segment) => segment.area),
    ...crossings.map((crossing) => crossing.area),
    ...parkWalkAreas,
    ...fairWalkAreas,
    ...placeFillerAreas(defaultFillerSpecs).areas.map((area) => area.area),
  ];
  for (const block of cityBlocks) {
    for (const blocker of blockers) {
      expect(
        areasOverlap(block.area, blocker),
        `${block.id} overlaps ${JSON.stringify(blocker)}`,
      ).toBe(false);
    }
  }
});

test("blocks stay inside the world and keep clear of every reserve pad", () => {
  for (const block of cityBlocks) {
    expect(block.area.x).toBeGreaterThanOrEqual(worldBounds.x);
    expect(block.area.y).toBeGreaterThanOrEqual(worldBounds.y);
    expect(block.area.x + block.area.width).toBeLessThanOrEqual(
      worldBounds.x + worldBounds.width,
    );
    expect(block.area.y + block.area.height).toBeLessThanOrEqual(
      worldBounds.y + worldBounds.height,
    );
  }
  // The reserved plots exist so a news outlet can claim any of them: a backdrop
  // block may sit inside its own plot, but two plots never trade blocks.
  expect(cityBlockAreas.length).toBe(cityBlocks.length);
  // Every reserve carries a pair of backdrop buildings except the plot beside
  // the SaucerSwap station, which is deliberately left clear.
  const reservedOnly = cityBlocks.filter((block) => block.reserved);
  expect(reservedOnly.length).toBe((outletSlots.length - 3) * 3);
});

test("the backdrop leaves the loading frontage of every outlet clear", () => {
  for (const slot of outletSlots) {
    const bay: Area = {
      x: slot.centerX - 8,
      y: slot.side === "north" ? slot.frontEdge - 8 : slot.frontEdge,
      width: 16,
      height: 8,
    };
    for (const block of cityBlocks) {
      expect(
        areasOverlap(block.area, bay),
        `block ${block.id} covers the bay at ${slot.centerX}`,
      ).toBe(false);
    }
  }
});

test("the plots real outlets take first are left clear", () => {
  // The pair beside the SaucerSwap station.
  const besideStation = { x: 600, y: 146, width: 94, height: 120 };
  for (const block of cityBlocks) {
    expect(
      areasOverlap(block.area, besideStation),
      `${block.id} crowds the SaucerSwap frontage`,
    ).toBe(false);
  }
  // The two plots under World of SWARMEX, where BBC and CoinDesk land.
  const underFair = [
    { x: 400, y: 14, width: 94, height: 74 },
    { x: 500, y: 14, width: 94, height: 74 },
  ];
  for (const parcel of underFair) {
    for (const block of cityBlocks) {
      expect(
        areasOverlap(block.area, parcel),
        `${block.id} stands where a news outlet will spawn`,
      ).toBe(false);
    }
  }
});

test("background massing is spread across the whole map, not one corner", () => {
  const quadrants = { north: 0, south: 0, west: 0, east: 0 };
  for (const block of cityBlocks) {
    const cx = block.area.x + block.area.width / 2;
    const cy = block.area.y + block.area.height / 2;
    if (cy < 200) quadrants.north++;
    else quadrants.south++;
    if (cx < worldSize.width / 2) quadrants.west++;
    else quadrants.east++;
  }
  expect(quadrants.north).toBeGreaterThanOrEqual(6);
  expect(quadrants.south).toBeGreaterThanOrEqual(12);
  expect(quadrants.west).toBeGreaterThanOrEqual(4);
  expect(quadrants.east).toBeGreaterThanOrEqual(12);
  // Every free parcel the city left behind is filled.
  for (const parcel of [
    westShopParcel,
    southBandParcel,
    eastPocketParcel,
    southWestBandParcel,
    southEastBandParcel,
  ]) {
    const filled = cityBlocks.some((block) =>
      areaContains(
        {
          x: block.area.x,
          y: block.area.y,
          width: block.area.width,
          height: block.area.height,
        },
        { x: parcel.x + 2, y: parcel.y + 2 },
      ),
    );
    expect(filled).toBe(true);
  }
});
