import type { Area } from "../building/building";

// SWARMEX Park: crypto-themed attractions placed in open ground the working
// city already leaves free. Each plot owns the paving pedestrians may use and
// the solid props they walk around, so art and navigation share one layout.
export type AttractionKind =
  | "token-garden"
  | "trading-arcade"
  | "nft-gallery"
  | "mining-zone"
  | "crypto-plaza"
  | "playground"
  | "staking-lounge";

export type ParkAttraction = Readonly<{
  id: AttractionKind;
  label: string;
  area: Area;
  accent: number;
  /** Paved ground drawn under the attraction and used as walkable ground. */
  paths: readonly Area[];
  /** Building, ride, or fountain footprints walkers must avoid. */
  solids: readonly Area[];
}>;

// Shared promenades stitch the west attractions into the city sidewalks.
export const parkBoulevard: Area = { x: -184, y: -142, width: 200, height: 16 };
export const parkGardenWalk: Area = {
  x: -150,
  y: -258,
  width: 10,
  height: 234,
};
export const parkArcadeWalk: Area = {
  x: -60,
  y: -258,
  width: 10,
  height: 290,
};
export const playgroundLink: Area = { x: -20, y: 404, width: 20, height: 12 };
export const playgroundWalk: Area = {
  x: -168,
  y: 404,
  width: 148,
  height: 12,
};
export const stakingLink: Area = { x: -24, y: 241, width: 24, height: 12 };
export const stakingWalk: Area = { x: -160, y: 241, width: 136, height: 12 };

// Paved aprons that stitch the Playground and Staking Lounge into the shared
// west promenade. They cross the gap between an attraction plot and the
// sidewalk, so they belong to the park walkways rather than either plot.
export const parkConnectors: readonly Area[] = [playgroundLink, stakingLink];

export const parkAttractions: readonly ParkAttraction[] = [
  {
    id: "token-garden",
    label: "TOKEN GARDEN",
    area: { x: -184, y: -258, width: 78, height: 116 },
    accent: 0x74ead8,
    paths: [
      { x: -166, y: -246, width: 44, height: 16 },
      { x: -166, y: -158, width: 44, height: 16 },
    ],
    solids: [
      { x: -182, y: -238, width: 14, height: 20 },
      { x: -120, y: -238, width: 12, height: 20 },
      { x: -182, y: -190, width: 14, height: 20 },
      { x: -120, y: -190, width: 12, height: 20 },
    ],
  },
  {
    id: "trading-arcade",
    label: "TRADING ARCADE",
    area: { x: -98, y: -258, width: 86, height: 116 },
    accent: 0xa8adff,
    paths: [],
    solids: [
      { x: -96, y: -256, width: 30, height: 108 },
      { x: -44, y: -256, width: 30, height: 108 },
    ],
  },
  {
    id: "nft-gallery",
    label: "NFT GALLERY",
    area: { x: -184, y: -126, width: 78, height: 102 },
    accent: 0xf47b68,
    paths: [],
    solids: [
      { x: -180, y: -122, width: 26, height: 92 },
      { x: -136, y: -122, width: 26, height: 92 },
    ],
  },
  {
    id: "mining-zone",
    label: "MINING ZONE",
    area: { x: -98, y: -126, width: 86, height: 158 },
    accent: 0xffbf53,
    paths: [],
    solids: [
      { x: -94, y: -120, width: 28, height: 136 },
      { x: -46, y: -120, width: 28, height: 136 },
    ],
  },
  {
    id: "crypto-plaza",
    label: "CRYPTO PLAZA",
    area: { x: 172, y: 316, width: 169, height: 136 },
    accent: 0x79dec8,
    paths: [
      { x: 248, y: 310, width: 16, height: 142 },
      { x: 176, y: 376, width: 165, height: 16 },
    ],
    solids: [
      { x: 197, y: 342, width: 16, height: 16 },
      { x: 180, y: 330, width: 24, height: 14 },
      { x: 300, y: 330, width: 24, height: 14 },
      { x: 180, y: 420, width: 24, height: 14 },
      { x: 300, y: 420, width: 24, height: 14 },
    ],
  },
  {
    id: "playground",
    label: "PLAYGROUND",
    area: { x: -184, y: 380, width: 164, height: 72 },
    accent: 0xf47b68,
    paths: [playgroundWalk],
    solids: [
      { x: -160, y: 384, width: 34, height: 14 },
      { x: -116, y: 384, width: 34, height: 14 },
      { x: -70, y: 384, width: 30, height: 14 },
      { x: -160, y: 420, width: 34, height: 14 },
      { x: -116, y: 420, width: 30, height: 14 },
      { x: -70, y: 420, width: 30, height: 14 },
    ],
  },
  {
    id: "staking-lounge",
    label: "STAKING LOUNGE",
    area: { x: -160, y: 234, width: 136, height: 26 },
    accent: 0x8ed1ff,
    paths: [stakingWalk],
    solids: [
      { x: -156, y: 235, width: 40, height: 5 },
      { x: -100, y: 235, width: 40, height: 5 },
      { x: -44, y: 235, width: 16, height: 5 },
      { x: -156, y: 254, width: 40, height: 5 },
      { x: -100, y: 254, width: 40, height: 5 },
      { x: -44, y: 254, width: 16, height: 5 },
    ],
  },
];

export const parkWalkAreas: readonly Area[] = [
  parkBoulevard,
  parkGardenWalk,
  parkArcadeWalk,
  ...parkConnectors,
  ...parkAttractions.flatMap((attraction) => attraction.paths),
];

export const parkSolids: readonly Area[] = parkAttractions.flatMap(
  (attraction) => attraction.solids,
);
