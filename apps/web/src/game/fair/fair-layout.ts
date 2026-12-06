import type { Area } from "../building/building";

// World of SWARMEX fills the empty north-east quadrant the working city never
// used: a fairground arced behind the avenue's north row of outlets. As with
// the west park, the layout owns the paving walkers may use and the ride
// footprints they walk around, so art and navigation cannot drift apart.
export const fairBounds: Area = { x: 342, y: -254, width: 450, height: 268 };

// Lawn is painted in two pieces so the west strip stops short of the coin park
// road and the top of the driveway.
export const fairLawnMain: Area = { x: 400, y: -254, width: 392, height: 268 };
export const fairLawnWest: Area = { x: 342, y: -254, width: 58, height: 230 };

// Paved ground: one midway along the outlets, a cross walk through the middle
// of the fair, three spokes off the midway, and the two ride aprons.
export const fairMidway: Area = { x: 400, y: 0, width: 388, height: 12 };
export const fairGateApron: Area = { x: 400, y: -40, width: 52, height: 52 };
export const fairCrossWalk: Area = { x: 420, y: -152, width: 318, height: 12 };
export const fairSpokeWest: Area = { x: 420, y: -152, width: 12, height: 152 };
export const fairSpokeMid: Area = { x: 588, y: -200, width: 12, height: 200 };
export const fairSpokeEast: Area = { x: 726, y: -152, width: 12, height: 152 };
export const fairUpperWalk: Area = { x: 600, y: -206, width: 190, height: 12 };
export const fairWheelApron: Area = { x: 458, y: -34, width: 122, height: 34 };
export const fairCarouselApron: Area = {
  x: 654,
  y: -50,
  width: 78,
  height: 50,
};
export const fairKartApron: Area = { x: 344, y: -40, width: 56, height: 12 };

export const fairWalkAreas: readonly Area[] = [
  fairMidway,
  fairGateApron,
  fairCrossWalk,
  fairSpokeWest,
  fairSpokeMid,
  fairSpokeEast,
  fairUpperWalk,
  fairWheelApron,
  fairCarouselApron,
  fairKartApron,
];

export type RideKind =
  | "ferris-wheel"
  | "carousel"
  | "coaster"
  | "drop-tower"
  | "bumper-cars"
  | "swings"
  | "tea-cups"
  | "whale-hunt"
  | "go-karts";

export type Ride = Readonly<{
  id: RideKind;
  label: string;
  area: Area;
  accent: number;
  /** Centre of the ride, in world pixels. */
  center?: { x: number; y: number };
  radius?: number;
}>;

export const rides: readonly Ride[] = [
  {
    id: "coaster",
    label: "COIN COASTER",
    area: { x: 404, y: -252, width: 176, height: 92 },
    accent: 0xf47b68,
    center: { x: 492, y: -206 },
    radius: 40,
  },
  {
    id: "bumper-cars",
    label: "BLOCK BUMPERS",
    area: { x: 604, y: -252, width: 184, height: 42 },
    accent: 0xa8adff,
  },
  {
    id: "ferris-wheel",
    label: "TOKEN WHEEL",
    area: { x: 470, y: -136, width: 100, height: 100 },
    accent: 0x74ead8,
    center: { x: 520, y: -86 },
    radius: 50,
  },
  {
    id: "drop-tower",
    label: "GAS FEE DROP",
    area: { x: 604, y: -96, width: 24, height: 24 },
    accent: 0xffbf53,
    center: { x: 616, y: -84 },
    radius: 12,
  },
  {
    id: "swings",
    label: "AIRDROP SWINGS",
    area: { x: 740, y: -134, width: 40, height: 36 },
    accent: 0x8ed1ff,
    center: { x: 760, y: -116 },
    radius: 18,
  },
  {
    id: "tea-cups",
    label: "TOKEN CUPS",
    area: { x: 600, y: -138, width: 44, height: 36 },
    accent: 0x79dec8,
    center: { x: 622, y: -120 },
    radius: 18,
  },
  {
    id: "whale-hunt",
    label: "WHALE HUNT",
    area: { x: 740, y: -72, width: 40, height: 32 },
    accent: 0xa8adff,
  },
  {
    id: "go-karts",
    label: "GASLESS KARTS",
    area: { x: 344, y: -156, width: 52, height: 116 },
    accent: 0xffbf53,
  },
  {
    id: "carousel",
    label: "STABLECOIN SWIRL",
    area: { x: 660, y: -116, width: 62, height: 62 },
    accent: 0xf47b68,
    center: { x: 691, y: -85 },
    radius: 31,
  },
];

export const fairSolids: readonly Area[] = rides.map((ride) => ride.area);

export type FairStall = Readonly<{
  x: number;
  y: number;
  label: string;
  accent: number;
}>;

// Ticket booth and snack stands line the midway, always off the pavement.
export const fairStalls: readonly FairStall[] = [
  { x: 452, y: -18, label: "TOKENS", accent: 0x74ead8 },
  { x: 630, y: -18, label: "SNACKS", accent: 0xffbf53 },
];

export const fairStallHeight = 16;
export const fairStallWidth = 24;

/** Banner arch over the gate apron, where the promenade meets the fair. */
export const fairArch = {
  board: { x: 400, y: -46, width: 44, height: 18 },
  posts: [402, 438] as const,
  postTop: -28,
  postHeight: 18,
} as const;

export const fairLamps: readonly { x: number; y: number }[] = [
  { x: 490, y: -2 },
  { x: 556, y: -2 },
  { x: 622, y: -2 },
  { x: 688, y: -2 },
  { x: 754, y: -2 },
  { x: 424, y: -156 },
  { x: 520, y: -156 },
  { x: 640, y: -156 },
  { x: 730, y: -156 },
];

export const fairBenches: readonly { x: number; y: number }[] = [
  { x: 470, y: -4 },
  { x: 580, y: -4 },
  { x: 700, y: -4 },
  { x: 466, y: -158 },
  { x: 700, y: -158 },
];

export const fairTrees: readonly { x: number; y: number; variant: 0 | 1 }[] = [
  { x: 446, y: -8, variant: 0 },
  { x: 534, y: -8, variant: 1 },
  { x: 660, y: -8, variant: 0 },
  { x: 780, y: -8, variant: 1 },
  { x: 412, y: -160, variant: 1 },
  { x: 600, y: -164, variant: 0 },
  { x: 790, y: -160, variant: 0 },
];

/** Where the fair's own walkers may stand, used by the pedestrian tests. */
export function isFairGround(x: number, y: number): boolean {
  return fairWalkAreas.some(
    (area) =>
      x >= area.x &&
      x < area.x + area.width &&
      y >= area.y &&
      y < area.y + area.height,
  );
}
