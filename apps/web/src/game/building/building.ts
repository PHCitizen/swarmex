export type Position = Readonly<{ x: number; y: number }>;
export type Area = Position & Readonly<{ width: number; height: number }>;

export function areaContains(area: Area, { x, y }: Position) {
  return (
    x >= area.x &&
    x < area.x + area.width &&
    y >= area.y &&
    y < area.y + area.height
  );
}

export const floorSize = { width: 400, height: 284 } as const;
export const worldSize = { width: 800, height: 460 } as const;
export const buildingBounds = { x: 16, y: 16, width: 325, height: 248 };

export const frontdeskTables = {
  BTC: { x: 95, y: 196 },
  ETH: { x: 95, y: 222 },
  HBAR: { x: 95, y: 248 },
} as const;

export const frontdeskBounds = ({ x, y }: Position): Area => ({
  x: x - 11,
  y: y - 15,
  width: 22,
  height: 21,
});

export const councilChairs = {
  Mira: { x: 49, y: 79 },
  Orin: { x: 125, y: 79 },
  Sable: { x: 87, y: 112 },
  Tess: { x: 87, y: 47 },
  Ward: { x: 119, y: 107 },
} as const;

export const rooms = {
  treasury: { x: 20, y: 158, width: 140, height: 102 },
  council: { x: 20, y: 20, width: 140, height: 114 },
  newsReader: { x: 201, y: 20, width: 135, height: 78 },
} as const;

export const doors = {
  treasury: { x: 156, top: 182, bottom: 210 },
  council: { x: 156, top: 105, bottom: 133 },
  newsReader: { x: 201, top: 60, bottom: 90 },
} as const;

export const newsReaderOffice = {
  desk: { x: 234, y: 47, width: 25, height: 11 },
  deskPosition: { x: 246, y: 62 },
  bed: { x: 285, y: 49, width: 32, height: 17 },
  bedPosition: { x: 301, y: 70 },
} as const;

export const constructionSite = { x: 201, y: 147, width: 135, height: 113 };

// The only connection out of the main building is its existing east entrance.
export const entranceApproach = { x: 325, y: 112, width: 38, height: 9 };
export const buildingEntrance = { x: 336, top: 104, bottom: 129 };
export const exteriorWalkway = { x: 349, y: 112, width: 44, height: 128 };
export const swapStation = { x: 410, y: 140, width: 164, height: 100 };
export const swapMachine = { x: 490, y: 162, width: 66, height: 63 };
export const swapSeats = [
  { x: 430, y: 214 },
  { x: 452, y: 214 },
  { x: 474, y: 214 },
] as const;
export const swapStationDoor = {
  x: swapSeats[1].x - 8,
  y: swapStation.y + 1,
  width: 16,
  height: 4,
} as const;
// Only this approach connects the avenue to the station's north edge.
export const stationApproach = {
  x: swapSeats[1].x - 4,
  y: swapStation.y - 16,
  width: 9,
  height: 24,
} as const;
export const swapDeliveryPoints = {
  guard: { x: 143, y: 248 },
  courier: { x: 140, y: 235 },
  counter: { x: 472, y: 199 },
  seat: swapSeats[0],
} as const;

export const vault = { x: 24, y: 182, width: 40, height: 70 };
export const troughs = [30, 117].map((x) => ({
  x,
  y: 142,
  width: 29,
  height: 9,
}));
export const councilTable = [
  { x: 87, y: 82, radius: 25 },
  { x: 87, y: 78, radius: 24 },
] as const;
