import type { Area } from "../building/building";
import { lowerSouthFrontEdge, outletSlots } from "../news/city-layout";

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
type SlotRule = Readonly<{ skip?: boolean; label?: string }>;

const slotRules: Readonly<Record<number, SlotRule>> = {
  // The two plots under World of SWARMEX are the avenue's live news frontage,
  // so their massing says what it is instead of posing as another provider.
  0: { label: "NEWS BUILDING" },
  1: { label: "NEWS BUILDING" },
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
  const alley = 6;
  const width = Math.floor((footprint.width - alley) / 2);
  const north = slot.side === "north";
  const y = north ? footprint.y : footprint.y + frontage;
  return [0, 1].map((column) => ({
    id: `reserved-${index}-${column}`,
    area: {
      x: footprint.x + column * (width + alley),
      y,
      width,
      height,
    },
    reserved: true,
    seed: index * 7 + column,
    label: rule?.label ?? labels[(index * 2 + column) % labels.length],
  })) satisfies CityBlock[];
}

// Parcels the working city leaves free. Each is verified by the district test
// against roads, walks, buildings, and reserve pads.
export const westShopParcel: Area = { x: -184, y: -22, width: 84, height: 51 };
export const southBandParcel: Area = { x: 396, y: 432, width: 204, height: 26 };
export const eastPocketParcel: Area = { x: 706, y: 272, width: 90, height: 26 };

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
  ...shopsInParcel("west", westShopParcel, 3, 4),
  ...shopsInParcel("south", southBandParcel, 4, 9),
  ...shopsInParcel("east", eastPocketParcel, 2, 14),
];

export const cityBlockAreas: readonly Area[] = cityBlocks.map(
  (block) => block.area,
);

/** Ground the blocks occupy, used by the walking tests as a blocker. */
export function isLowerSouthBlock(block: CityBlock): boolean {
  return block.area.y >= lowerSouthFrontEdge;
}
