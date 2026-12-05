import { avenue, outletSlots } from "../news/city-layout";
import { outletArea } from "../news/news-city";
import { outletAppearance } from "../news/outlet-appearance";
import { type Area, buildingBounds, swapStation, worldSize } from "./building";
import { coinParkBounds, coinParkRoad } from "./coin-park";
import { gpuFarmBounds, solarFarmBounds } from "./gpu-farm";

export type FillerKind = "civic-plaza" | "courier-lot";

export type FillerSpec = Readonly<{
  id: string;
  kind: FillerKind;
  label: string;
  width: number;
  height: number;
}>;

export type FillerRoadSegment = Readonly<{
  area: Area;
  orientation: "horizontal" | "vertical";
  junction?: "east-driveway" | "west-driveway" | "south-spur";
}>;

export type PlacedFillerArea = Readonly<{
  spec: FillerSpec;
  area: Area;
  gateX: number;
}>;

export type FillerLayout = Readonly<{
  areas: readonly PlacedFillerArea[];
  roads: readonly FillerRoadSegment[];
}>;

export const fillerRoadWidth = 24;
export const fillerSpurWidth = 20;
export const fillerRoadCurb = 3;
export const drivewayRoad = {
  x: 349,
  y: 0,
  width: 44,
  height: worldSize.height,
} as const;

export const defaultFillerSpecs: readonly FillerSpec[] = [
  {
    id: "civic-plaza",
    kind: "civic-plaza",
    label: "BREAK PLAZA",
    width: 144,
    height: 112,
  },
  {
    id: "courier-lot",
    kind: "courier-lot",
    label: "TRANSIT LOT",
    width: 172,
    height: 112,
  },
];

function padArea(area: Area, marginX: number, marginY = marginX): Area {
  return {
    x: area.x - marginX,
    y: area.y - marginY,
    width: area.width + marginX * 2,
    height: area.height + marginY * 2,
  };
}

export function areasOverlap(a: Area, b: Area): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

// Delivery vehicles from lower-south news plots (slots 4 & 5) travel along y = 304.
export const lowerSouthDeliveryCorridor: Area = {
  x: 372,
  y: 294,
  width: 190,
  height: 20,
};

/**
 * Reserved footprints for all primary ("needed") buildings, plots, and main roads
 * in the city. Connecting roads may cross active delivery lanes, while filler
 * buildings avoid both reserved buildings and delivery corridors.
 */
export function reservedBuildingAreas(): readonly Area[] {
  const maxNewsPlots = outletSlots.map((slot) =>
    padArea(
      outletArea(
        {
          ...outletAppearance("Reserved layout", slot.side),
          width: 85,
          depth: slot.side === "north" ? 74 : 120,
        },
        slot,
      ),
      5,
    ),
  );

  return [
    padArea(coinParkBounds, 6),
    padArea(coinParkRoad, fillerRoadCurb),
    padArea(gpuFarmBounds, 6),
    padArea(solarFarmBounds, 6),
    padArea(buildingBounds, 6),
    drivewayRoad,
    {
      x: avenue.x,
      y: avenue.y - 14,
      width: avenue.width,
      height: avenue.height + 28,
    },
    {
      x: swapStation.x - 6,
      y: swapStation.y - 6,
      width: swapStation.width + 12,
      height: swapStation.height + 30,
    },
    ...maxNewsPlots,
  ];
}

/**
 * All reserved footprints including primary buildings, plots, main roads,
 * and active delivery corridors where filler buildings must not be placed.
 */
export function reservedCityAreas(): readonly Area[] {
  return [...reservedBuildingAreas(), lowerSouthDeliveryCorridor];
}

function isAreaClear(candidate: Area, blockers: readonly Area[]): boolean {
  return !blockers.some((blocker) => areasOverlap(candidate, blocker));
}

function buildNorthConnectingRoads(
  area: Area,
  gateX: number,
  blockers: readonly Area[],
): readonly FillerRoadSegment[] | null {
  const spurHeight = 12;
  const laneY = area.y - spurHeight - fillerRoadWidth;
  if (laneY - fillerRoadCurb < 8) return null;

  const spurX = gateX - fillerSpurWidth / 2;
  const spurArea: Area = {
    x: spurX,
    y: laneY + fillerRoadWidth,
    width: fillerSpurWidth,
    height: spurHeight,
  };
  const spurClearance = padArea(spurArea, fillerRoadCurb + 2, 0);
  if (!isAreaClear(spurClearance, blockers)) return null;

  // West of the driveway: branch east to the driveway's west edge.
  if (area.x + area.width <= drivewayRoad.x) {
    const laneArea: Area = {
      x: spurX,
      y: laneY,
      width: drivewayRoad.x - spurX,
      height: fillerRoadWidth,
    };
    const laneClearance: Area = {
      x: laneArea.x - (fillerRoadCurb + 2),
      y: laneArea.y - (fillerRoadCurb + 1),
      width: laneArea.width + (fillerRoadCurb + 2),
      height: laneArea.height + (fillerRoadCurb + 1) * 2,
    };
    if (!isAreaClear(laneClearance, blockers)) return null;
    return [
      {
        area: laneArea,
        orientation: "horizontal",
        junction: "east-driveway",
      },
      {
        area: spurArea,
        orientation: "vertical",
        junction: "south-spur",
      },
    ];
  }

  // East of the driveway: branch west to the driveway's east edge.
  const drivewayEast = drivewayRoad.x + drivewayRoad.width;
  if (area.x >= drivewayEast) {
    const laneArea: Area = {
      x: drivewayEast,
      y: laneY,
      width: spurX + fillerSpurWidth - drivewayEast,
      height: fillerRoadWidth,
    };
    const laneClearance: Area = {
      x: laneArea.x,
      y: laneArea.y - (fillerRoadCurb + 1),
      width: laneArea.width + (fillerRoadCurb + 2),
      height: laneArea.height + (fillerRoadCurb + 1) * 2,
    };
    if (!isAreaClear(laneClearance, blockers)) return null;
    return [
      {
        area: laneArea,
        orientation: "horizontal",
        junction: "west-driveway",
      },
      {
        area: spurArea,
        orientation: "vertical",
        junction: "south-spur",
      },
    ];
  }

  return null;
}

function mergeCollinearSegments(
  segments: readonly FillerRoadSegment[],
  orientation: "horizontal" | "vertical",
): FillerRoadSegment[] {
  const isHorizontal = orientation === "horizontal";
  const sorted = segments
    .filter((segment) => segment.orientation === orientation)
    .sort((a, b) =>
      isHorizontal
        ? a.area.y - b.area.y ||
          a.area.height - b.area.height ||
          a.area.x - b.area.x
        : a.area.x - b.area.x ||
          a.area.width - b.area.width ||
          a.area.y - b.area.y,
    );

  const merged: FillerRoadSegment[] = [];
  for (const segment of sorted) {
    const prev = merged.at(-1);
    const sameTrack =
      prev !== undefined &&
      (isHorizontal
        ? prev.area.y === segment.area.y &&
          prev.area.height === segment.area.height &&
          segment.area.x <= prev.area.x + prev.area.width
        : prev.area.x === segment.area.x &&
          prev.area.width === segment.area.width &&
          segment.area.y <= prev.area.y + prev.area.height);

    if (!sameTrack || !prev) {
      merged.push(segment);
      continue;
    }

    const area: Area = isHorizontal
      ? {
          x: prev.area.x,
          y: prev.area.y,
          width:
            Math.max(
              prev.area.x + prev.area.width,
              segment.area.x + segment.area.width,
            ) - prev.area.x,
          height: prev.area.height,
        }
      : {
          x: prev.area.x,
          y: prev.area.y,
          width: prev.area.width,
          height:
            Math.max(
              prev.area.y + prev.area.height,
              segment.area.y + segment.area.height,
            ) - prev.area.y,
        };

    merged[merged.length - 1] = {
      area,
      orientation,
      junction: prev.junction ?? segment.junction,
    };
  }
  return merged;
}

/**
 * Merges overlapping or contiguous collinear road segments so shared lanes
 * render without internal end-caps, and orders horizontals before verticals
 * so spur junctions open horizontal curbs cleanly.
 */
export function mergeFillerRoads(
  roads: readonly FillerRoadSegment[],
): FillerRoadSegment[] {
  return [
    ...mergeCollinearSegments(roads, "horizontal"),
    ...mergeCollinearSegments(roads, "vertical"),
  ];
}

/**
 * Finds open space in `world` after all `reserved` areas and already-placed
 * fillers, placing each temporary/filler spec only where both its footprint
 * and a connecting road to the primary road network fit cleanly.
 */
export function placeFillerAreas(
  specs: readonly FillerSpec[],
  reservedBuildings: readonly Area[] = reservedBuildingAreas(),
  bounds: Area = { x: 0, y: 0, ...worldSize },
  buildingOnlyBlockers: readonly Area[] = [lowerSouthDeliveryCorridor],
): FillerLayout {
  const areas: PlacedFillerArea[] = [];
  const roads: FillerRoadSegment[] = [];
  const buildingOccupied = [...reservedBuildings, ...buildingOnlyBlockers];
  const roadOccupied = [...reservedBuildings];
  const edgeMargin = 16;
  const step = 4;

  for (const spec of specs) {
    let placed: PlacedFillerArea | undefined;
    let connectedRoads: readonly FillerRoadSegment[] = [];

    const minX = bounds.x + edgeMargin + 8;
    const maxX = bounds.x + bounds.width - edgeMargin - spec.width;
    const minY = bounds.y + edgeMargin;
    const maxY = bounds.y + bounds.height - edgeMargin - spec.height;

    for (let y = minY; y <= maxY && !placed; y += step) {
      for (let x = minX; x <= maxX && !placed; x += step) {
        const candidate: Area = {
          x,
          y,
          width: spec.width,
          height: spec.height,
        };
        if (!isAreaClear(padArea(candidate, 8), buildingOccupied)) continue;

        const gateX = x + Math.floor(spec.width / 2);
        const candidateRoads = buildNorthConnectingRoads(
          candidate,
          gateX,
          roadOccupied,
        );
        if (!candidateRoads) continue;

        placed = { spec, area: candidate, gateX };
        connectedRoads = candidateRoads;
      }
    }

    if (!placed) continue;
    areas.push(placed);
    roads.push(...connectedRoads);
    const paddedPlaced = padArea(placed.area, 8);
    buildingOccupied.push(
      paddedPlaced,
      ...connectedRoads.map((road) => padArea(road.area, fillerRoadCurb)),
    );
    roadOccupied.push(paddedPlaced);
  }

  return { areas, roads: mergeFillerRoads(roads) };
}
