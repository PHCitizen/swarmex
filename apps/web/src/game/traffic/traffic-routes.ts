import type { Area, Position } from "../building/building";

// Ambient traffic drives the city's own streets. Routes are short polylines
// that start and end at the map edge, so a car that finishes simply re-enters
// from the other side of the frame instead of popping in mid-street.
export type CarRoute = Readonly<{
  id: string;
  /** Ordered waypoints along the road network. */
  points: readonly Position[];
}>;

// Lane centres, chosen inside the painted roadway and clear of the delivery
// lanes the news couriers use (avenue y = 110 / 122, driveway x = 372).
export const drivewayNorthLaneX = 357;
export const drivewaySouthLaneX = 385;
export const avenueEastLaneY = 104;
export const avenueWestLaneY = 128;

export const carRoutes: readonly CarRoute[] = [
  {
    // Up the driveway and away east along the avenue.
    id: "north-run",
    points: [
      { x: drivewayNorthLaneX, y: 460 },
      { x: drivewayNorthLaneX, y: avenueEastLaneY },
      { x: 800, y: avenueEastLaneY },
    ],
  },
  {
    // In from the avenue and down the driveway.
    id: "south-run",
    points: [
      { x: 800, y: avenueWestLaneY },
      { x: drivewaySouthLaneX, y: avenueWestLaneY },
      { x: drivewaySouthLaneX, y: 460 },
    ],
  },
];

/**
 * Roadway a car may occupy. Cars are cosmetic, so this is also what the tests
 * sample against: a lane that drifts off these rectangles is a bug.
 */
export const trafficRoadAreas: readonly Area[] = [
  { x: 393, y: 100, width: 407, height: 32 }, // avenue
  { x: 349, y: 0, width: 44, height: 460 }, // driveway
];

export function routeLength(route: CarRoute): number {
  let total = 0;
  for (let index = 1; index < route.points.length; index++) {
    total += segmentLength(route, index);
  }
  return total;
}

function segmentLength(route: CarRoute, index: number): number {
  const from = route.points[index - 1];
  const to = route.points[index];
  return Math.hypot(to.x - from.x, to.y - from.y);
}

export function pointAlongRoute(route: CarRoute, distance: number): Position {
  let remaining = distance;
  for (let index = 1; index < route.points.length; index++) {
    const length = segmentLength(route, index);
    if (remaining <= length || index === route.points.length - 1) {
      const from = route.points[index - 1];
      const to = route.points[index];
      const ratio = length === 0 ? 0 : Math.min(1, remaining / length);
      return {
        x: from.x + (to.x - from.x) * ratio,
        y: from.y + (to.y - from.y) * ratio,
      };
    }
    remaining -= length;
  }
  return route.points[0];
}

export function headingAlongRoute(route: CarRoute, distance: number): Position {
  let remaining = distance;
  for (let index = 1; index < route.points.length; index++) {
    const length = segmentLength(route, index);
    if (remaining < length || index === route.points.length - 1) {
      const from = route.points[index - 1];
      const to = route.points[index];
      const span = Math.max(1, length);
      return { x: (to.x - from.x) / span, y: (to.y - from.y) / span };
    }
    remaining -= length;
  }
  return { x: 0, y: 1 };
}

export function isTrafficRoad({ x, y }: Position): boolean {
  return trafficRoadAreas.some(
    (area) =>
      x >= area.x &&
      x <= area.x + area.width &&
      y >= area.y &&
      y <= area.y + area.height,
  );
}
