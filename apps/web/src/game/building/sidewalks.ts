import type { Area, Position } from "./building";

// One source of truth for the city's pedestrian infrastructure. The art
// renderer and the ambient walker graph both read these rectangles, so a
// sidewalk cannot drift away from the route that uses it.
export type SidewalkOrientation = "horizontal" | "vertical";

export type SidewalkSegment = Readonly<{
  id: string;
  area: Area;
  orientation: SidewalkOrientation;
}>;

export type Crossing = Readonly<{
  id: string;
  area: Area;
  /** Bars follow the direction a pedestrian walks across the road. */
  walk: "north-south" | "east-west";
}>;

export type SidewalkBench = Readonly<{
  x: number;
  y: number;
  facing: "north" | "south" | "east" | "west";
}>;

export type StreetLight = Readonly<{
  x: number;
  y: number;
  accent: number;
}>;

export type SidewalkTree = Readonly<{
  x: number;
  y: number;
  variant: 0 | 1;
}>;

/**
 * A wayfinding sign stands on open ground beside a walk, never on the
 * pavement or the road: `x`/`y` is the top-left corner of the board, and the
 * post drops out of one side of it.
 */
export type DirectionSign = Readonly<{
  x: number;
  y: number;
  lines: readonly string[];
  post: "above" | "below";
}>;

export const sidewalkSegments: readonly SidewalkSegment[] = [
  {
    id: "west-promenade",
    area: { x: 0, y: -258, width: 16, height: 718 },
    orientation: "vertical",
  },
  {
    id: "north-promenade",
    area: { x: 0, y: 8, width: 349, height: 8 },
    orientation: "horizontal",
  },
  {
    id: "park-south-walk",
    area: { x: 0, y: -24, width: 349, height: 8 },
    orientation: "horizontal",
  },
  {
    id: "east-promenade-north",
    area: { x: 341, y: 8, width: 8, height: 268 },
    orientation: "vertical",
  },
  {
    id: "east-promenade-south",
    area: { x: 341, y: 300, width: 8, height: 160 },
    orientation: "vertical",
  },
  {
    id: "driveway-shoulder-north",
    area: { x: 393, y: 8, width: 7, height: 92 },
    orientation: "vertical",
  },
  {
    id: "driveway-shoulder-south",
    area: { x: 393, y: 132, width: 7, height: 144 },
    orientation: "vertical",
  },
  {
    id: "avenue-north-walk",
    area: { x: 400, y: 90, width: 400, height: 10 },
    orientation: "horizontal",
  },
  {
    id: "avenue-south-walk",
    area: { x: 400, y: 132, width: 400, height: 14 },
    orientation: "horizontal",
  },
  {
    id: "south-lane-north-west",
    area: { x: 86, y: 268, width: 263, height: 8 },
    orientation: "horizontal",
  },
  {
    id: "south-lane-north-east",
    area: { x: 393, y: 268, width: 307, height: 8 },
    orientation: "horizontal",
  },
  {
    id: "south-lane-south-west",
    area: { x: 86, y: 300, width: 255, height: 10 },
    orientation: "horizontal",
  },
  {
    id: "south-lane-south-east",
    area: { x: 594, y: 300, width: 106, height: 10 },
    orientation: "horizontal",
  },
];

export const crossings: readonly Crossing[] = [
  {
    id: "coin-park",
    area: { x: 168, y: -16, width: 20, height: 24 },
    walk: "north-south",
  },
  {
    id: "coin-park-east",
    area: { x: 341, y: -16, width: 8, height: 24 },
    walk: "north-south",
  },
  {
    id: "driveway-north",
    area: { x: 341, y: 59, width: 60, height: 6 },
    walk: "east-west",
  },
  {
    id: "driveway-avenue",
    area: { x: 341, y: 133, width: 60, height: 6 },
    walk: "east-west",
  },
  {
    id: "driveway-lane-walk",
    area: { x: 341, y: 268, width: 60, height: 8 },
    walk: "east-west",
  },
  {
    id: "avenue-west",
    area: { x: 393, y: 100, width: 8, height: 32 },
    walk: "north-south",
  },
  {
    id: "east-lane",
    area: { x: 341, y: 276, width: 8, height: 24 },
    walk: "north-south",
  },
  {
    id: "lane-plaza",
    area: { x: 86, y: 276, width: 20, height: 36 },
    walk: "north-south",
  },
  {
    id: "lane-courier",
    area: { x: 680, y: 276, width: 20, height: 36 },
    walk: "north-south",
  },
];

export const sidewalkBenches: readonly SidewalkBench[] = [
  { x: 60, y: 12, facing: "north" },
  { x: 300, y: 12, facing: "north" },
  { x: 590, y: 140, facing: "north" },
  { x: 770, y: 140, facing: "north" },
  { x: 48, y: 362, facing: "east" },
  { x: 141, y: 362, facing: "west" },
];

export const streetLights: readonly StreetLight[] = [
  { x: 12, y: -70, accent: 0x74ead8 },
  { x: 12, y: 60, accent: 0xffbf53 },
  { x: 12, y: 170, accent: 0x74ead8 },
  { x: 12, y: 330, accent: 0xffbf53 },
  { x: 12, y: 430, accent: 0x74ead8 },
  { x: 350, y: 40, accent: 0x74ead8 },
  { x: 350, y: 210, accent: 0xffbf53 },
  { x: 350, y: 400, accent: 0x74ead8 },
  { x: 405, y: 116, accent: 0xffbf53 },
  { x: 405, y: 200, accent: 0x74ead8 },
  { x: 405, y: 344, accent: 0xffbf53 },
  { x: 440, y: 137, accent: 0x74ead8 },
  { x: 720, y: 137, accent: 0xffbf53 },
  { x: 440, y: 93, accent: 0xffbf53 },
  { x: 720, y: 93, accent: 0x74ead8 },
  { x: 130, y: 270, accent: 0x74ead8 },
  { x: 560, y: 270, accent: 0xffbf53 },
  { x: 740, y: 270, accent: 0x74ead8 },
  { x: 130, y: 306, accent: 0xffbf53 },
  { x: 560, y: 306, accent: 0x74ead8 },
];

export const sidewalkTrees: readonly SidewalkTree[] = [
  { x: 10, y: 32, variant: 0 },
  { x: 10, y: 104, variant: 1 },
  { x: 10, y: 214, variant: 0 },
  { x: 10, y: 380, variant: 1 },
  { x: 10, y: 446, variant: 0 },
  { x: 352, y: 190, variant: 1 },
  { x: 352, y: 356, variant: 0 },
  { x: 410, y: 164, variant: 1 },
  { x: 410, y: 256, variant: 0 },
  { x: 430, y: 140, variant: 1 },
  { x: 700, y: 140, variant: 0 },
  { x: 180, y: 270, variant: 0 },
  { x: 610, y: 270, variant: 1 },
  { x: 180, y: 306, variant: 1 },
  { x: 610, y: 306, variant: 0 },
];

// Boards sit on the open ground that borders each crossing, so a sign never
// covers the sidewalk it points along. `signArea` (below) is what the tests
// and the painter both use.
export const directionSigns: readonly DirectionSign[] = [
  // Park gateway, at the foot of the west promenade where it meets the
  // south lane.
  { x: 18, y: 268, lines: ["SWARMEX", "PARK"], post: "below" },
  // Coin Park crossing, on the east side of the driveway head.
  { x: 351, y: -34, lines: ["PARK", "PLAZA"], post: "below" },
  // East promenade crossing, beside the transit lot turn.
  { x: 700, y: 240, lines: ["ARCADE", "PLAZA"], post: "below" },
  // Playground entrance on the south half of the west promenade.
  { x: 18, y: 428, lines: ["PLAY", "GROUND"], post: "below" },
];

export const signPostHeight = 10;

export function signBoardArea(sign: DirectionSign): Area {
  const width = Math.max(...sign.lines.map((line) => line.length * 4)) + 6;
  return {
    x: sign.x,
    y: sign.y,
    width,
    height: sign.lines.length * 7 + 4,
  };
}

/** Board plus post: the footprint a sign needs to stay clear of pavement. */
export function signArea(sign: DirectionSign): Area {
  const board = signBoardArea(sign);
  return sign.post === "below"
    ? {
        ...board,
        height: board.height + signPostHeight,
      }
    : {
        ...board,
        y: board.y - signPostHeight,
        height: board.height + signPostHeight,
      };
}

export const sidewalkGroundAreas: readonly Area[] = [
  ...sidewalkSegments.map((segment) => segment.area),
  ...crossings.map((crossing) => crossing.area),
];

/** Zebra pads are the only road surface pedestrians may occupy. */
export function isCrossingAt(position: Position): boolean {
  return crossings.some(
    ({ area }) =>
      position.x >= area.x &&
      position.x < area.x + area.width &&
      position.y >= area.y &&
      position.y < area.y + area.height,
  );
}
