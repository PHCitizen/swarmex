import { type Area, areaContains, type Position } from "../building/building";
import { coinParkRoad } from "../building/coin-park";
import {
  defaultFillerSpecs,
  drivewayRoad,
  lowerSouthDeliveryCorridor,
  placeFillerAreas,
} from "../building/filler-layout";
import { isCrossingAt, sidewalkGroundAreas } from "../building/sidewalks";
import { fairWalkAreas } from "../fair/fair-layout";
import { avenue } from "../news/city-layout";
import { parkWalkAreas } from "../park/park-layout";

// Ambient pedestrians follow an authored waypoint network instead of a second
// whole-world navigation grid. Every node and edge sits on pavement the city
// art actually draws: sidewalks, crossings, plazas, and park promenades.
export type WalkNodeKind = "path" | "plaza" | "park" | "bench";

export type WalkNode = Readonly<{
  id: string;
  x: number;
  y: number;
  kind: WalkNodeKind;
  /** Benches remember which way a seated pedestrian faces. */
  facing?: "north" | "south" | "east" | "west";
  /** Road crossings are transit-only; they are never spawn points. */
  spawn?: false;
}>;

export type DestinationId =
  | "coin-park"
  | "break-plaza"
  | "transit-lot"
  | "avenue"
  | "north-walk"
  | "west-walk"
  | "token-garden"
  | "trading-arcade"
  | "nft-gallery"
  | "mining-zone"
  | "crypto-plaza"
  | "playground"
  | "staking-lounge"
  | "world-of-swarmex"
  | "token-wheel"
  | "swirl"
  | "swings"
  | "tea-cups"
  | "whale-hunt"
  | "go-karts"
  | "coin-coaster"
  | "block-bumpers";

export type Destination = Readonly<{
  id: DestinationId;
  label: string;
  nodes: readonly string[];
  /** Relative chance of choosing this destination. */
  weight: number;
}>;

export const walkNodes: readonly WalkNode[] = [
  // West promenade, stitched to the new park boulevard and the south lawn.
  { id: "west-north", x: 8, y: -250, kind: "path" },
  { id: "west-boulevard", x: 8, y: -133, kind: "path" },
  { id: "west-park", x: 8, y: -20, kind: "path" },
  { id: "west-north-walk", x: 8, y: 12, kind: "path" },
  { id: "west-mid-north", x: 8, y: 140, kind: "path" },
  { id: "west-staking", x: 8, y: 247, kind: "path" },
  { id: "west-mid", x: 8, y: 270, kind: "path" },
  { id: "west-mid-south", x: 8, y: 390, kind: "path" },
  { id: "west-playground", x: 8, y: 410, kind: "path" },
  { id: "west-south", x: 8, y: 452, kind: "path" },

  // North promenade between the Coin Park road and the main building.
  { id: "north-mid-west", x: 96, y: 12, kind: "path" },
  { id: "north-park", x: 178, y: 12, kind: "path" },
  { id: "north-mid-east", x: 260, y: 12, kind: "path" },
  { id: "north-east", x: 345, y: 12, kind: "path" },
  { id: "north-bench-west", x: 60, y: 12, kind: "bench", facing: "north" },
  { id: "north-bench-east", x: 300, y: 12, kind: "bench", facing: "north" },

  // Coin Park south walk and its painted crossing.
  { id: "park-walk-west", x: 60, y: -20, kind: "path" },
  { id: "park-gate", x: 178, y: -20, kind: "park" },
  { id: "park-walk-east", x: 260, y: -20, kind: "path" },
  { id: "park-walk-end", x: 345, y: -20, kind: "path" },

  // East promenade between the main building and the driveway.
  { id: "east-mid-north", x: 345, y: 62, kind: "path" },
  { id: "east-avenue", x: 345, y: 136, kind: "path" },
  { id: "east-lane-north", x: 345, y: 272, kind: "path" },
  { id: "east-lane-south", x: 345, y: 305, kind: "path" },
  { id: "east-south", x: 345, y: 452, kind: "path" },

  // Driveway east shoulder links the north walk, avenue, and south lane.
  { id: "shoulder-north", x: 397, y: 62, kind: "path" },
  { id: "shoulder-north-avenue", x: 397, y: 96, kind: "path" },
  { id: "avenue-west", x: 397, y: 136, kind: "path" },
  { id: "shoulder-lane-north", x: 397, y: 272, kind: "path" },

  // Avenue promenades on both sides of the road.
  { id: "north-avenue-west", x: 450, y: 95, kind: "path" },
  { id: "north-avenue-mid", x: 600, y: 95, kind: "path" },
  { id: "north-avenue-east", x: 780, y: 95, kind: "path" },
  { id: "avenue-mid-west", x: 500, y: 136, kind: "path" },
  { id: "avenue-mid", x: 640, y: 136, kind: "path" },
  { id: "avenue-east", x: 786, y: 136, kind: "path" },
  { id: "avenue-bench-west", x: 590, y: 138, kind: "bench", facing: "north" },
  { id: "avenue-bench-east", x: 770, y: 138, kind: "bench", facing: "north" },

  // South connecting lane, with crossings only at the plaza and transit spurs.
  { id: "lane-plaza-north", x: 96, y: 272, kind: "path" },
  { id: "lane-mid-north", x: 220, y: 272, kind: "path" },
  { id: "lane-east-north", x: 520, y: 272, kind: "path" },
  { id: "lane-courier-north", x: 690, y: 272, kind: "path" },
  { id: "lane-plaza-south", x: 96, y: 305, kind: "path", spawn: false },
  { id: "lane-plaza-east", x: 112, y: 305, kind: "path" },
  { id: "lane-crypto", x: 256, y: 305, kind: "path" },
  { id: "lane-south-east", x: 620, y: 305, kind: "path" },
  { id: "lane-courier-west", x: 674, y: 305, kind: "path" },
  { id: "lane-courier-south", x: 690, y: 305, kind: "path", spawn: false },

  // Break Plaza loop around the fountain.
  { id: "plaza-gate", x: 96, y: 316, kind: "plaza" },
  { id: "plaza-north", x: 96, y: 344, kind: "plaza" },
  { id: "plaza-west", x: 64, y: 373, kind: "plaza" },
  { id: "plaza-east", x: 128, y: 373, kind: "plaza" },
  { id: "plaza-south", x: 96, y: 396, kind: "plaza" },
  { id: "plaza-bench-west", x: 48, y: 362, kind: "bench", facing: "east" },
  { id: "plaza-bench-east", x: 141, y: 362, kind: "bench", facing: "west" },

  // Transit Lot apron and drive aisle.
  { id: "courier-gate", x: 690, y: 316, kind: "plaza" },
  { id: "courier-apron", x: 690, y: 348, kind: "plaza" },
  { id: "courier-booth", x: 720, y: 350, kind: "plaza" },
  { id: "courier-aisle", x: 690, y: 358, kind: "plaza" },
  { id: "courier-aisle-west", x: 620, y: 358, kind: "plaza" },
  { id: "courier-aisle-east", x: 760, y: 358, kind: "plaza" },

  // Coin Park gate and south lawn, outside the statue ring.
  { id: "park-south", x: 178, y: -36, kind: "park" },
  { id: "park-lawn-west", x: 150, y: -52, kind: "park" },
  { id: "park-lawn-east", x: 206, y: -52, kind: "park" },

  // SWARMEX Park: west boulevard and its four attractions.
  { id: "park-boulevard-west", x: -145, y: -133, kind: "path" },
  { id: "park-boulevard-mid", x: -55, y: -133, kind: "path" },
  { id: "park-boulevard-east", x: -10, y: -133, kind: "path" },
  { id: "token-south", x: -145, y: -170, kind: "park" },
  { id: "token-north", x: -145, y: -238, kind: "park" },
  { id: "nft-mid", x: -145, y: -70, kind: "plaza" },
  { id: "nft-south", x: -145, y: -34, kind: "plaza" },
  { id: "arcade-south", x: -55, y: -170, kind: "plaza" },
  { id: "arcade-north", x: -55, y: -238, kind: "plaza" },
  { id: "mining-mid", x: -55, y: -70, kind: "plaza" },
  { id: "mining-south", x: -55, y: -8, kind: "plaza" },

  // Playground and Staking Lounge spur off the west promenade.
  { id: "playground-east", x: -30, y: 410, kind: "park" },
  { id: "playground-mid", x: -90, y: 410, kind: "park" },
  { id: "playground-west", x: -150, y: 410, kind: "park" },
  { id: "staking-east", x: -32, y: 247, kind: "plaza" },
  { id: "staking-mid", x: -90, y: 247, kind: "plaza" },
  { id: "staking-west", x: -148, y: 247, kind: "plaza" },

  // World of SWARMEX: a midway along the north outlets, three spokes, a
  // cross walk, and the ride aprons.
  { id: "shoulder-fair", x: 397, y: 12, kind: "path" },
  { id: "fair-gate", x: 404, y: 6, kind: "plaza" },
  { id: "fair-midway-west", x: 470, y: 6, kind: "path" },
  { id: "fair-midway-mid", x: 556, y: 6, kind: "path" },
  { id: "fair-midway-east", x: 680, y: 6, kind: "path" },
  { id: "fair-midway-end", x: 780, y: 6, kind: "path" },
  { id: "wheel-front", x: 470, y: -12, kind: "plaza" },
  { id: "wheel-deck", x: 520, y: -12, kind: "plaza" },
  { id: "wheel-east", x: 570, y: -12, kind: "plaza" },
  { id: "spoke-west-foot", x: 426, y: 6, kind: "path" },
  { id: "spoke-west-mid", x: 426, y: -60, kind: "path" },
  { id: "spoke-west-top", x: 426, y: -128, kind: "path" },
  { id: "cross-west", x: 426, y: -146, kind: "path" },
  { id: "cross-mid", x: 520, y: -146, kind: "path" },
  { id: "cross-east", x: 640, y: -146, kind: "path" },
  { id: "cross-end", x: 732, y: -146, kind: "path" },
  { id: "spoke-mid-foot", x: 594, y: 6, kind: "path" },
  { id: "spoke-mid-low", x: 594, y: -60, kind: "path" },
  { id: "spoke-mid-high", x: 594, y: -120, kind: "path" },
  { id: "spoke-mid-top", x: 594, y: -195, kind: "path" },
  { id: "bumper-east", x: 700, y: -195, kind: "path" },
  { id: "spoke-east-foot", x: 732, y: 6, kind: "path" },
  { id: "spoke-east-mid", x: 732, y: -60, kind: "path" },
  { id: "spoke-east-top", x: 732, y: -128, kind: "path" },
  { id: "swirl-foot", x: 690, y: 6, kind: "path" },
  { id: "swirl-gate", x: 690, y: -22, kind: "plaza" },
  { id: "swirl-deck", x: 690, y: -44, kind: "plaza" },
  { id: "swirl-east", x: 732, y: -44, kind: "path" },
  { id: "kart-gate", x: 404, y: -28, kind: "path" },
  { id: "kart-view", x: 368, y: -28, kind: "path" },

  // Crypto Plaza between the main building and the south lane.
  { id: "crypto-north", x: 256, y: 340, kind: "plaza" },
  { id: "crypto-center", x: 256, y: 384, kind: "plaza" },
  { id: "crypto-south", x: 256, y: 428, kind: "plaza" },
  { id: "crypto-west", x: 210, y: 384, kind: "plaza" },
  { id: "crypto-east", x: 292, y: 384, kind: "plaza" },
  { id: "crypto-east-gate", x: 345, y: 384, kind: "path" },
];

export const crossingEdges: readonly (readonly [string, string])[] = [
  ["north-park", "park-gate"],
  ["north-east", "park-walk-end"],
  ["east-mid-north", "shoulder-north"],
  ["east-avenue", "avenue-west"],
  ["east-lane-north", "shoulder-lane-north"],
  ["east-lane-north", "east-lane-south"],
  ["shoulder-north-avenue", "avenue-west"],
  ["lane-plaza-north", "lane-plaza-south"],
  ["lane-plaza-south", "lane-plaza-east"],
  ["lane-plaza-south", "plaza-gate"],
  ["lane-courier-north", "lane-courier-south"],
  ["lane-courier-south", "lane-courier-west"],
  ["lane-courier-south", "courier-gate"],
];

const authoredWalkEdges: readonly (readonly [string, string])[] = [
  // West promenade.
  ["west-north", "west-boulevard"],
  ["west-boulevard", "west-park"],
  ["west-park", "west-north-walk"],
  ["west-north-walk", "west-mid-north"],
  ["west-mid-north", "west-staking"],
  ["west-staking", "west-mid"],
  ["west-mid", "west-mid-south"],
  ["west-mid-south", "west-playground"],
  ["west-playground", "west-south"],

  // North promenade, with benches directly on the walk.
  ["west-north-walk", "north-bench-west"],
  ["north-bench-west", "north-mid-west"],
  ["north-mid-west", "north-park"],
  ["north-park", "north-mid-east"],
  ["north-mid-east", "north-bench-east"],
  ["north-bench-east", "north-east"],

  // Coin Park south walk.
  ["west-park", "park-walk-west"],
  ["park-walk-west", "park-gate"],
  ["park-gate", "park-walk-east"],
  ["park-walk-east", "park-walk-end"],

  // East promenade.
  ["north-east", "east-mid-north"],
  ["east-mid-north", "east-avenue"],
  ["east-avenue", "east-lane-north"],
  ["east-lane-south", "east-south"],

  // Driveway shoulder and avenue promenades.
  ["shoulder-north", "shoulder-north-avenue"],
  ["shoulder-north-avenue", "north-avenue-west"],
  ["north-avenue-west", "north-avenue-mid"],
  ["north-avenue-mid", "north-avenue-east"],
  ["avenue-west", "avenue-mid-west"],
  ["avenue-mid-west", "avenue-bench-west"],
  ["avenue-bench-west", "avenue-mid"],
  ["avenue-mid", "avenue-bench-east"],
  ["avenue-bench-east", "avenue-east"],
  ["avenue-west", "shoulder-lane-north"],

  // South lane north walk.
  ["lane-plaza-north", "lane-mid-north"],
  ["lane-mid-north", "east-lane-north"],
  ["shoulder-lane-north", "lane-east-north"],
  ["lane-east-north", "lane-courier-north"],

  // South lane south walk, split around lower-south delivery bays.
  ["lane-plaza-east", "lane-crypto"],
  ["lane-crypto", "east-lane-south"],
  ["lane-south-east", "lane-courier-west"],

  // Break Plaza loop.
  ["plaza-gate", "plaza-north"],
  ["plaza-north", "plaza-west"],
  ["plaza-north", "plaza-east"],
  ["plaza-west", "plaza-south"],
  ["plaza-east", "plaza-south"],
  ["plaza-west", "plaza-bench-west"],
  ["plaza-east", "plaza-bench-east"],

  // Transit Lot.
  ["courier-gate", "courier-apron"],
  ["courier-apron", "courier-booth"],
  ["courier-apron", "courier-aisle"],
  ["courier-aisle", "courier-aisle-west"],
  ["courier-aisle", "courier-aisle-east"],
  ["courier-booth", "courier-aisle-east"],

  // Coin Park interior.
  ["park-gate", "park-south"],
  ["park-south", "park-lawn-west"],
  ["park-south", "park-lawn-east"],

  // West park boulevard.
  ["west-boulevard", "park-boulevard-east"],
  ["park-boulevard-east", "park-boulevard-mid"],
  ["park-boulevard-mid", "park-boulevard-west"],

  // Token Garden and NFT Gallery share the garden walk.
  ["park-boulevard-west", "token-south"],
  ["token-south", "token-north"],
  ["park-boulevard-west", "nft-mid"],
  ["nft-mid", "nft-south"],

  // Trading Arcade and Mining Zone share the arcade walk.
  ["park-boulevard-mid", "arcade-south"],
  ["arcade-south", "arcade-north"],
  ["park-boulevard-mid", "mining-mid"],
  ["mining-mid", "mining-south"],

  // Playground and Staking Lounge.
  ["west-playground", "playground-east"],
  ["playground-east", "playground-mid"],
  ["playground-mid", "playground-west"],
  ["west-staking", "staking-east"],
  ["staking-east", "staking-mid"],
  ["staking-mid", "staking-west"],

  // World of SWARMEX.
  ["shoulder-north", "shoulder-fair"],
  ["shoulder-fair", "fair-gate"],
  ["fair-gate", "fair-midway-west"],
  ["fair-midway-west", "fair-midway-mid"],
  ["fair-midway-mid", "fair-midway-east"],
  ["fair-midway-east", "fair-midway-end"],
  ["fair-midway-west", "wheel-front"],
  ["wheel-front", "wheel-deck"],
  ["wheel-deck", "wheel-east"],
  ["fair-midway-west", "spoke-west-foot"],
  ["spoke-west-foot", "spoke-west-mid"],
  ["spoke-west-mid", "spoke-west-top"],
  ["spoke-west-top", "cross-west"],
  ["cross-west", "cross-mid"],
  ["cross-mid", "cross-east"],
  ["cross-east", "cross-end"],
  ["fair-midway-mid", "spoke-mid-foot"],
  ["spoke-mid-foot", "spoke-mid-low"],
  ["spoke-mid-low", "spoke-mid-high"],
  ["spoke-mid-high", "spoke-mid-top"],
  ["spoke-mid-top", "bumper-east"],
  ["fair-midway-east", "swirl-foot"],
  ["swirl-foot", "swirl-gate"],
  ["swirl-gate", "swirl-deck"],
  ["swirl-deck", "swirl-east"],
  ["fair-gate", "kart-gate"],
  ["kart-gate", "kart-view"],
  ["swirl-east", "spoke-east-mid"],
  ["fair-midway-end", "spoke-east-foot"],
  ["spoke-east-foot", "spoke-east-mid"],
  ["spoke-east-mid", "spoke-east-top"],
  ["spoke-east-top", "cross-end"],

  // Crypto Plaza.
  ["lane-crypto", "crypto-north"],
  ["crypto-north", "crypto-center"],
  ["crypto-center", "crypto-south"],
  ["crypto-west", "crypto-center"],
  ["crypto-center", "crypto-east"],
  ["crypto-east-gate", "crypto-east"],
];

export const walkEdges: readonly (readonly [string, string])[] = [
  ...authoredWalkEdges,
  ...crossingEdges,
];

export const destinations: readonly Destination[] = [
  {
    id: "coin-park",
    label: "Coin Park",
    nodes: ["park-gate", "park-south", "park-lawn-west", "park-lawn-east"],
    weight: 2,
  },
  {
    id: "break-plaza",
    label: "Break Plaza",
    nodes: [
      "plaza-north",
      "plaza-west",
      "plaza-east",
      "plaza-south",
      "plaza-bench-west",
      "plaza-bench-east",
    ],
    weight: 2,
  },
  {
    id: "transit-lot",
    label: "Transit Lot",
    nodes: [
      "courier-apron",
      "courier-booth",
      "courier-aisle",
      "courier-aisle-west",
      "courier-aisle-east",
    ],
    weight: 1,
  },
  {
    id: "avenue",
    label: "Avenue",
    nodes: [
      "avenue-west",
      "avenue-mid-west",
      "avenue-mid",
      "avenue-east",
      "avenue-bench-west",
      "avenue-bench-east",
      "north-avenue-west",
      "north-avenue-mid",
      "north-avenue-east",
    ],
    weight: 3,
  },
  {
    id: "north-walk",
    label: "North Walk",
    nodes: [
      "north-mid-west",
      "north-park",
      "north-mid-east",
      "north-bench-west",
      "north-bench-east",
    ],
    weight: 2,
  },
  {
    id: "west-walk",
    label: "West Walk",
    nodes: [
      "west-north",
      "west-boulevard",
      "west-mid-north",
      "west-mid",
      "west-mid-south",
      "west-south",
    ],
    weight: 1,
  },
  {
    id: "token-garden",
    label: "Token Garden",
    nodes: ["token-south", "token-north"],
    weight: 2,
  },
  {
    id: "trading-arcade",
    label: "Trading Arcade",
    nodes: ["arcade-south", "arcade-north"],
    weight: 2,
  },
  {
    id: "nft-gallery",
    label: "NFT Gallery",
    nodes: ["nft-mid", "nft-south"],
    weight: 1,
  },
  {
    id: "mining-zone",
    label: "Mining Zone",
    nodes: ["mining-mid", "mining-south"],
    weight: 1,
  },
  {
    id: "crypto-plaza",
    label: "Crypto Plaza",
    nodes: [
      "crypto-center",
      "crypto-west",
      "crypto-east",
      "crypto-south",
      "crypto-north",
    ],
    weight: 3,
  },
  {
    id: "playground",
    label: "Playground",
    nodes: ["playground-mid", "playground-west"],
    weight: 2,
  },
  {
    id: "world-of-swarmex",
    label: "World of SWARMEX",
    nodes: [
      "fair-gate",
      "fair-midway-west",
      "fair-midway-mid",
      "fair-midway-east",
      "fair-midway-end",
      "cross-mid",
      "cross-east",
    ],
    weight: 4,
  },
  {
    id: "token-wheel",
    label: "Token Wheel",
    nodes: ["wheel-front", "wheel-deck", "wheel-east"],
    weight: 3,
  },
  {
    id: "swirl",
    label: "Stablecoin Swirl",
    nodes: ["swirl-gate", "swirl-deck"],
    weight: 2,
  },
  {
    id: "swings",
    label: "Airdrop Swings",
    nodes: ["spoke-east-mid", "spoke-east-top"],
    weight: 2,
  },
  {
    id: "tea-cups",
    label: "Token Cups",
    nodes: ["spoke-mid-high", "spoke-mid-low"],
    weight: 2,
  },
  {
    id: "whale-hunt",
    label: "Whale Hunt",
    nodes: ["spoke-east-mid"],
    weight: 1,
  },
  {
    id: "go-karts",
    label: "Gasless Karts",
    nodes: ["kart-view", "kart-gate"],
    weight: 2,
  },
  {
    id: "coin-coaster",
    label: "Coin Coaster",
    nodes: ["cross-west", "cross-mid", "spoke-west-top"],
    weight: 2,
  },
  {
    id: "block-bumpers",
    label: "Block Bumpers",
    nodes: ["bumper-east", "spoke-mid-top"],
    weight: 1,
  },
  {
    id: "staking-lounge",
    label: "Staking Lounge",
    nodes: ["staking-mid", "staking-west"],
    weight: 1,
  },
];

/**
 * Ground the authored paths occupy. Tests use this to prove that no pedestrian
 * strays onto a road or into a building; art code does not need it.
 */
export const pedestrianGroundAreas: readonly Area[] = [
  ...sidewalkGroundAreas,
  ...parkWalkAreas,
  ...fairWalkAreas,
  { x: 24, y: 312, width: 144, height: 112 },
  { x: 604, y: 312, width: 172, height: 112 },
  { x: 144, y: -60, width: 68, height: 72 },
];

/** Vehicle surfaces walkers may only touch on a painted crossing. */
const pedestrianRoadAreas: readonly Area[] = [
  avenue,
  drivewayRoad,
  coinParkRoad,
  lowerSouthDeliveryCorridor,
  ...placeFillerAreas(defaultFillerSpecs).roads.map((road) => road.area),
];

export function isPedestrianGround(position: Position): boolean {
  if (!pedestrianGroundAreas.some((area) => areaContains(area, position))) {
    return false;
  }
  // Crossing pads are painted onto the roadway; everywhere else a walker may
  // not be nudged off the pavement and into a delivery lane.
  if (
    pedestrianRoadAreas.some((area) => areaContains(area, position)) &&
    !isCrossingAt(position)
  ) {
    return false;
  }
  return true;
}

const crossingEdgeKeys = new Set(
  crossingEdges.flatMap(([a, b]) => [`${a}>${b}`, `${b}>${a}`]),
);

export function isCrossingEdge(from: string, to: string): boolean {
  return crossingEdgeKeys.has(`${from}>${to}`);
}

const nodeById = new Map(walkNodes.map((node) => [node.id, node]));
const neighbors = new Map<string, string[]>();
for (const [a, b] of walkEdges) {
  neighbors.set(a, [...(neighbors.get(a) ?? []), b]);
  neighbors.set(b, [...(neighbors.get(b) ?? []), a]);
}

const routeCache = new Map<string, readonly string[]>();

/** BFS over the waypoint graph. Returns node ids including both endpoints. */
export function routeBetween(
  from: string,
  to: string,
): readonly string[] | null {
  if (!nodeById.has(from) || !nodeById.has(to)) return null;
  if (from === to) return [from];

  const cacheKey = `${from}>${to}`;
  const cached = routeCache.get(cacheKey);
  if (cached) return cached;

  const previous = new Map<string, string>([[from, from]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current === to) break;
    for (const next of neighbors.get(current) ?? []) {
      if (previous.has(next)) continue;
      previous.set(next, current);
      queue.push(next);
    }
  }
  if (!previous.has(to)) return null;

  const route: string[] = [];
  for (let node = to; node !== from; node = previous.get(node) ?? from) {
    route.push(node);
  }
  route.push(from);
  route.reverse();
  routeCache.set(cacheKey, route);
  return route;
}

export function walkNode(id: string): WalkNode {
  const node = nodeById.get(id);
  if (!node) throw new Error(`Unknown walk node: ${id}`);
  return node;
}

export function walkNodePosition(id: string): Position {
  const { x, y } = walkNode(id);
  return { x, y };
}

export const spawnNodes: readonly WalkNode[] = walkNodes.filter(
  (node) => node.spawn !== false,
);

export const walkNodeCount = walkNodes.length;
export const walkEdgeCount = walkEdges.length;
