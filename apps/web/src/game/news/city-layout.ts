import type { Position } from "../building/building";

// The avenue joins the main building's driveway at its west end. Two lanes
// keep outbound deliveries and return trips from meeting head-on.
export const avenue = { x: 393, y: 100, width: 407, height: 32 } as const;
export const outboundLaneY = 110;
export const returnLaneY = 122;
export const deliveryPoint = { x: 372, y: outboundLaneY } as const;
export const mailbox = { x: 344, y: 104, width: 12, height: 13 } as const;
export const mailboxPosition = { x: 356, y: 118 } as const;

export type OutletSide = "north" | "south";

// Front edges face the avenue; buildings grow away from it so every sign and
// loading bay stays visible from the road.
export const northFrontEdge = 88;
export const southFrontEdge = 146;
// The first two south plots leave the roadside station's marked area clear.
export const lowerSouthFrontEdge = 310;

export type OutletSlot = Readonly<{
  index: number;
  side: OutletSide;
  centerX: number;
  frontEdge: number;
  bay: Position;
}>;

const columns = 4;
const slotWidth = 94;
const slotGap = 6;
const firstSlotX = 400;

// Discoveries fill the north row first so providers stay above the avenue;
// only once it is full do new buildings spill onto the south row.
function slotAt(index: number): OutletSlot {
  const side: OutletSide = index < columns ? "north" : "south";
  const column = index % columns;
  const centerX = firstSlotX + column * (slotWidth + slotGap) + slotWidth / 2;
  const frontEdge =
    side === "north"
      ? northFrontEdge
      : column < 2
        ? lowerSouthFrontEdge
        : southFrontEdge;
  return {
    index,
    side,
    centerX,
    frontEdge,
    bay: { x: centerX, y: side === "north" ? frontEdge + 6 : frontEdge - 6 },
  };
}

// Four plots north and four south of the avenue. The north row is claimed
// first, so the first providers are all visible on the top side of the road.
export const outletSlots: readonly OutletSlot[] = Array.from(
  { length: columns * 2 },
  (_, index) => slotAt(index),
);

// Beside the east edge of the SaucerSwap station, facing the same avenue.
// This dedicated market-data provider plot is never claimed by a news source.
export const coinGeckoSlot: OutletSlot = {
  ...outletSlots[6],
  centerX: outletSlots[6].centerX - 20,
  bay: { ...outletSlots[6].bay, x: outletSlots[6].bay.x - 20 },
};
export const newsOutletSlots = outletSlots.filter(
  ({ index }) => index !== coinGeckoSlot.index,
);

export type DeliveryRoute = Readonly<{
  waypoints: readonly Position[];
  dwellIndex: number;
}>;

/** A loop from the outlet bay to the mailbox and back to the same bay. */
export function deliveryRoute({ bay }: OutletSlot): DeliveryRoute {
  if (bay.y === lowerSouthFrontEdge - 6) {
    // Approach the lower overflow plots via the driveway, not through the
    // station now occupying their old roadside footprints.
    return {
      waypoints: [
        bay,
        { x: deliveryPoint.x, y: bay.y },
        { x: deliveryPoint.x, y: outboundLaneY },
        { x: deliveryPoint.x, y: returnLaneY },
        { x: deliveryPoint.x, y: bay.y },
        bay,
      ],
      dwellIndex: 2,
    };
  }
  return {
    waypoints: [
      bay,
      { x: bay.x, y: outboundLaneY },
      { x: deliveryPoint.x, y: outboundLaneY },
      { x: deliveryPoint.x, y: returnLaneY },
      { x: bay.x, y: returnLaneY },
      bay,
    ],
    dwellIndex: 2,
  };
}
