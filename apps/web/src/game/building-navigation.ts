import {
  type Area,
  buildingBounds,
  constructionSites,
  councilTable,
  doors,
  floorSize,
  frontdeskBounds,
  frontdeskTables,
  type Position,
  rooms,
  troughs,
  vault,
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

function contains(area: Area, { x, y }: Position) {
  return (
    x >= area.x &&
    x < area.x + area.width &&
    y >= area.y &&
    y < area.y + area.height
  );
}

const publicFloor = pad(buildingBounds, -insetX, -insetY);
const roomLayouts = (["treasury", "council"] as const).map((name) => {
  const room = rooms[name];
  const door = doors[name];
  return {
    outer: pad(room, clearance.x, clearance.y),
    interior: pad(room, -insetX, -insetY),
    doorway: {
      x: room.x + room.width - insetX,
      y: door.top + insetY,
      width: insetX + clearance.x,
      height: door.bottom - door.top - 2 * insetY,
    },
  };
});
const obstacles = [
  ...constructionSites,
  vault,
  ...Object.values(frontdeskTables).map(frontdeskBounds),
  ...troughs,
].map((area) => pad(area, clearance.x, clearance.y));

const findFloorPath = createNavigation(floorSize, (position) => {
  if (!contains(publicFloor, position)) return false;
  for (const { outer, interior, doorway } of roomLayouts) {
    if (
      contains(outer, position) &&
      !contains(interior, position) &&
      !contains(doorway, position)
    )
      return false;
  }
  return (
    !obstacles.some((area) => contains(area, position)) &&
    !councilTable.some(({ x, y, radius }) => {
      const dx = Math.max(0, Math.abs(position.x - x) - clearance.x);
      const dy = Math.max(0, Math.abs(position.y - y) - clearance.y);
      return Math.hypot(dx, dy) <= radius;
    })
  );
});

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
