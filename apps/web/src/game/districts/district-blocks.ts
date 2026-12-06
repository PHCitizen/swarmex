import type { Area } from "../building/building";
import { swapStation } from "../building/building";
import {
  coinGeckoSlot,
  lowerSouthFrontEdge,
  outletSlots,
} from "../news/city-layout";

// City backdrop blocks. The map still had large bare stretches: the eight
// reserved News District plots are invisible until a provider arrives, plus a
// few parcels between the park, the farms, and the lanes. This layer draws
// dense city massing into exactly those rectangles, underneath the news layer,
// so the city reads as built-up at full zoom-out. Real outlets are painted on
// top of their reserved block when they appear.
export type CityBlock = Readonly<{
  id: string;
  area: Area;
  /** Reserved for a future news outlet, so the news layer paints over this. */
  reserved: boolean;
  seed: number;
  label: string;
}>;

const labels = [
  "NODE",
  "LEDGER",
  "ORACLE",
  "DEFI",
  "BRIDGE",
  "STAKE",
  "MINT",
  "ORBIT",
  "VAULT",
  "RELAY",
  "GASLESS",
  "SIGNAL",
  "WALLET",
  "NONCE",
  "FORK",
  "CHAIN",
  "SWAP",
  "INDEX",
] as const;

const reservedBlockWidth = 85;

function blockArea(slot: (typeof outletSlots)[number]): Area {
  const x = Math.round(slot.centerX - reservedBlockWidth / 2);
  return slot.side === "north"
    ? { x, y: slot.frontEdge - 74, width: reservedBlockWidth, height: 74 }
    : { x, y: slot.frontEdge, width: reservedBlockWidth, height: 120 };
}

/** Per-slot exceptions, kept in one place so the intent stays readable. */
type SlotRule = Readonly<{ skip?: boolean }>;

const slotRules: Readonly<Record<number, SlotRule>> = {
  // The two plots under World of SWARMEX are the frontage real outlets take
  // first (BBC, CoinDesk, ...), so no backdrop may stand there: a provider
  // building has to land on bare ground.
  0: { skip: true },
  1: { skip: true },
  // The pair beside the SaucerSwap station crowded its frontage.
  6: { skip: true },
};

/** Splits a reserved plot into two neighbouring buildings with a back alley. */
function splitReserved(slot: (typeof outletSlots)[number], index: number) {
  const rule = slotRules[index];
  if (rule?.skip) return [] as CityBlock[];
  const footprint = blockArea(slot);
  // Buildings sit against the back of the plot and leave the frontage clear:
  // that strip carries the loading bay and, on the lower-south row, the
  // delivery corridor.
  const frontage = 10;
  const height = footprint.height - frontage;
  // Three narrower buildings read denser than two wide ones and fill the
  // frontage the city blocks were leaving bare.
  const columns = 3;
  const alley = 5;
  const width = Math.floor((footprint.width - alley * (columns - 1)) / columns);
  const north = slot.side === "north";
  const y = north ? footprint.y : footprint.y + frontage;
  return Array.from({ length: columns }, (_, column) => ({
    id: `reserved-${index}-${column}`,
    area: {
      x: footprint.x + column * (width + alley),
      y,
      width,
      height,
    },
    reserved: true,
    seed: index * 7 + column,
    label: labels[(index * 3 + column) % labels.length],
  })) satisfies CityBlock[];
}

// Parcels the working city leaves free. Each is verified by the district test
// against roads, walks, buildings, and reserve pads.
export const westShopParcel: Area = { x: -184, y: -22, width: 84, height: 51 };
export const southBandParcel: Area = { x: 396, y: 432, width: 204, height: 26 };
export const eastPocketParcel: Area = { x: 706, y: 272, width: 90, height: 26 };
export const southWestBandParcel: Area = {
  x: 16,
  y: 426,
  width: 120,
  height: 28,
};
export const southEastBandParcel: Area = {
  x: 600,
  y: 426,
  width: 196,
  height: 28,
};
// The strip between the GPU Farm and the Solar Farm. The conduit runs cross it,
// so the buildings sit in the gaps between those trenches.
export const farmGapParcel: Area = { x: -168, y: 236, width: 156, height: 22 };
// The band behind the Swap Station, between the station pad and the south lane.
export const stationBackParcel: Area = {
  x: 404,
  y: 244,
  width: 192,
  height: 24,
};
// The pocket beside the SWARMEX PARK sign, between the building and the lane.
export const forecourtParcel: Area = { x: 58, y: 266, width: 26, height: 28 };

const farmGapBuildings: readonly Area[] = [
  { x: -168, y: 236, width: 28, height: 22 },
  { x: -112, y: 236, width: 44, height: 22 },
  { x: -40, y: 236, width: 28, height: 22 },
];

function shopsInParcel(
  id: string,
  parcel: Area,
  count: number,
  seedBase: number,
): CityBlock[] {
  const gap = 6;
  const width = Math.floor((parcel.width - gap * (count - 1)) / count);
  return Array.from({ length: count }, (_, index) => ({
    id: `${id}-${index}`,
    area: {
      x: parcel.x + index * (width + gap),
      y: parcel.y,
      width,
      height: parcel.height,
    },
    reserved: false,
    seed: seedBase + index * 3,
    label: labels[(seedBase + index) % labels.length],
  }));
}

export const cityBlocks: readonly CityBlock[] = [
  ...outletSlots.flatMap((slot, index) => splitReserved(slot, index)),
  ...shopsInParcel("west", westShopParcel, 4, 4),
  ...shopsInParcel("south", southBandParcel, 5, 9),
  ...shopsInParcel("east", eastPocketParcel, 2, 14),
  ...shopsInParcel("southwest", southWestBandParcel, 3, 17),
  ...shopsInParcel("southeast", southEastBandParcel, 5, 20),
  ...shopsInParcel("station", stationBackParcel, 4, 27),
  {
    id: "coingecko-shop",
    area: {
      x: coinGeckoSlot.centerX - 36,
      y: swapStation.y + swapStation.height + 4,
      width: 90,
      height: 24,
    },
    reserved: false,
    seed: 32,
    label: "INDEX",
  },
  ...shopsInParcel("forecourt", forecourtParcel, 1, 31),
  ...farmGapBuildings.map((area, index) => ({
    id: `farmgap-${index}`,
    area,
    reserved: false,
    seed: 24 + index * 5,
    label: labels[24 + index],
  })),
];

export const cityBlockAreas: readonly Area[] = cityBlocks.map(
  (block) => block.area,
);

/** Ground the blocks occupy, used by the walking tests as a blocker. */
export function isLowerSouthBlock(block: CityBlock): boolean {
  return block.area.y >= lowerSouthFrontEdge;
}
