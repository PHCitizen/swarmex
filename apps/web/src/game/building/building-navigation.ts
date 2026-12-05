import { avenue, deliveryPoint, returnLaneY } from "../news/city-layout";
import {
  type Area,
  areaContains,
  buildingBounds,
  buildingEntrance,
  constructionSite,
  councilTable,
  doors,
  entranceApproach,
  exteriorWalkway,
  frontdeskBounds,
  frontdeskTables,
  newsReaderOffice,
  type Position,
  rooms,
  stationApproach,
  swapMachine,
  swapStation,
  swapStationDoor,
  troughs,
  vault,
  worldSize,
} from "./building";
import { createNavigation } from "./navigation";

// Fit the full 24px sprite width, but measure depth at its ground anchor.
const clearance = { x: 12, y: 4 };
const wall = 4;
const insetX = wall + clearance.x;
const insetY = wall + clearance.y;

function pad(area: Area, marginX: number, marginY: number): Area {
  return {
    x: area.x - marginX,
    y: area.y - marginY,
    width: area.width + 2 * marginX,
    height: area.height + 2 * marginY,
  };
}

const publicFloor = pad(buildingBounds, -insetX, -insetY);
const walkableFloor = [
  publicFloor,
  entranceApproach,
  exteriorWalkway,
  pad(avenue, 0, -clearance.y),
  stationApproach,
  pad(swapStation, -clearance.x, -clearance.y),
];
const roomLayouts = (Object.keys(rooms) as (keyof typeof rooms)[]).map(
  (name) => {
    const room = rooms[name];
    const door = doors[name];
    return {
      outer: pad(room, clearance.x, clearance.y),
      interior: pad(room, -insetX, -insetY),
      doorway: {
        x:
          door.x < room.x + room.width / 2
            ? room.x - clearance.x
            : room.x + room.width - insetX,
        y: door.top + insetY,
        width: insetX + clearance.x,
        height: door.bottom - door.top - 2 * insetY,
      },
    };
  },
);
const obstacles = [
  constructionSite,
  newsReaderOffice.desk,
  newsReaderOffice.bed,
  vault,
  swapMachine,
  ...Object.values(frontdeskTables).map(frontdeskBounds),
  ...troughs,
].map((area) => pad(area, clearance.x, clearance.y));

export const { findPath: findFloorPath, blockedAreas: blockedFloorAreas } =
  createNavigation(worldSize, (position) => {
    if (!walkableFloor.some((area) => areaContains(area, position)))
      return false;
    for (const { outer, interior, doorway } of roomLayouts) {
      if (
        areaContains(outer, position) &&
        !areaContains(interior, position) &&
        !areaContains(doorway, position)
      )
        return false;
    }
    return (
      !obstacles.some((area) => areaContains(area, position)) &&
      !councilTable.some(({ x, y, radius }) => {
        const dx = Math.max(0, Math.abs(position.x - x) - clearance.x);
        const dy = Math.max(0, Math.abs(position.y - y) - clearance.y);
        return Math.hypot(dx, dy) <= radius;
      })
    );
  });

/** Street travel uses the same entrances as the artwork, in either direction. */
export function findSwapDeliveryPath(
  from: Position,
  to: Position,
): readonly Position[] | null {
  const fromStation = areaContains(swapStation, from);
  const toStation = areaContains(swapStation, to);
  if (fromStation === toStation) return findFloorPath(from, to);

  const entranceY = Math.floor(
    (buildingEntrance.top + buildingEntrance.bottom) / 2,
  );
  const doorX = swapStationDoor.x + swapStationDoor.width / 2;
  const street: Position[] = [
    { x: buildingEntrance.x, y: entranceY },
    { x: deliveryPoint.x, y: entranceY },
    { x: deliveryPoint.x, y: returnLaneY },
    { x: doorX, y: returnLaneY },
    { x: doorX, y: swapStationDoor.y + 2 },
    { x: doorX, y: swapStation.y + 8 },
  ];
  const stops = toStation ? street : street.reverse();
  const route: Position[] = [];
  let previous = from;
  for (const destination of [...stops, to]) {
    const segment = findFloorPath(previous, destination);
    if (!segment) return null;
    route.push(...segment);
    previous = destination;
  }
  return route;
}

// Plan a fixed trip once, but still route from a Character's actual position
// when another action takes it somewhere else.
export function planFloorTrip(
  start: Position,
  destination: Position,
): typeof findFloorPath {
  const route = findFloorPath(start, destination);
  const samePosition = (a: Position, b: Position) => a.x === b.x && a.y === b.y;
  return (from, to) =>
    samePosition(from, start) && samePosition(to, destination)
      ? route
      : findFloorPath(from, to);
}
