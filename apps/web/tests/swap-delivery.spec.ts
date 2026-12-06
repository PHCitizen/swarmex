import { expect, test } from "@playwright/test";
import type { SwapQuote } from "@swarmex/saucerswap";
import {
  type Position,
  swapDeliveryPoints,
  swapMachine,
  swapSeats,
  swapStation,
} from "../src/game/building/building";
import { findFloorPath } from "../src/game/building/building-navigation";
import { SwapDelivery } from "../src/game/swap-delivery";
import type { SwapSessionState } from "../src/swap/swap-session";

const quote: SwapQuote = {
  from: "HBAR",
  to: "SAUCE",
  mode: "exact-in",
  amountIn: "1",
  amountOut: "49",
  minAmountOut: "48",
  route: ["HBAR", "SAUCE"],
  expiresAt: "2030-01-01T00:00:00Z",
};

function fixture() {
  let state: SwapSessionState = {
    quoteState: { status: "idle" },
    refreshing: false,
    accountId: "0.0.42",
    hasKey: true,
    canConfirm: false,
    canExecute: false,
    supportedAssets: [],
    maxFee: 2,
  };
  let selectedId = "1";
  const listeners = new Set<() => void>();
  const delivery = new SwapDelivery({
    current: () => {
      const selected = {
        id: "1",
        state,
        request: { from: "HBAR", to: "SAUCE", amount: "1" } as const,
      };
      const other = {
        id: "2",
        state: {
          ...state,
          activeQuote: undefined,
          confirmation: undefined,
          attempt: undefined,
          quoteState: { status: "idle" } as const,
        },
        request: { from: "HBAR", to: "USDC", amount: "2" } as const,
      };
      return {
        entries: [selected, other],
        selected: selectedId === "1" ? selected : other,
      };
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  const update = (patch: Partial<SwapSessionState>) => {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  };
  const review = () => {
    update({ activeQuote: quote, quoteState: { status: "quoted", quote } });
    update({ confirmation: { accountId: "0.0.42", quote } });
  };
  const execute = () => {
    update({
      confirmation: undefined,
      attempt: { status: "running", transactions: [] },
    });
  };
  const until = (status: string) => {
    for (let i = 0; i < 1000 && delivery.current().status !== status; i++) {
      delivery.advance(100);
    }
    expect(delivery.current().status).toBe(status);
    return delivery.current();
  };
  const select = (id: string) => {
    selectedId = id;
    for (const listener of listeners) listener();
  };
  return { delivery, update, review, execute, until, select, listeners };
}

test("the guard holds the offered token, returns it on cancellation, and spawns no courier", () => {
  const { delivery, review, update, until, select } = fixture();
  review();
  expect(delivery.current().guardItem).toBe("HBAR");
  expect(delivery.current().courier).toBeUndefined();
  update({ confirmation: undefined });
  expect(delivery.current().returningItem).toBe("HBAR");
  expect(delivery.current().courier).toBeUndefined();
  until("");
  expect(delivery.current().returningItem).toBeUndefined();
  expect(delivery.current().guardPosition).toEqual(swapDeliveryPoints.guard);
  // Neither browsing nor quote refresh undoes the user's cancellation.
  select("2");
  select("1");
  update({ activeQuote: { ...quote, amountOut: "50" } });
  expect(delivery.current().guardItem).toBeUndefined();
});

test("accepted swap delivers the input, sits until confirmation, returns output, then despawns", () => {
  const { delivery, review, execute, update, until } = fixture();
  review();
  execute();
  expect(delivery.current().status).toBe("Guard → courier");
  until("Delivering HBAR");
  expect(delivery.current().guardItem).toBeUndefined();
  expect(delivery.current().courier?.item).toBe("HBAR");
  until("Waiting for confirmation");
  expect(delivery.current().courier).toMatchObject({
    position: swapDeliveryPoints.seat,
    seated: true,
    item: undefined,
  });
  delivery.advance(60_000);
  expect(delivery.current().status).toBe("Waiting for confirmation");
  update({ attempt: { status: "confirmed", transactions: [] } });
  until("Bringing back SAUCE");
  expect(delivery.current().courier?.item).toBe("SAUCE");
  until("SAUCE received by guard");
  expect(delivery.current().guardItem).toBe("SAUCE");
  until("");
  expect(delivery.current().courier).toBeUndefined();
});

test("an instant confirmation still depicts the full delivery rather than losing the running state", () => {
  const { delivery, review, execute, update, until } = fixture();
  review();
  execute();
  update({ attempt: { status: "confirmed", transactions: [] } });
  expect(delivery.current().status).toBe("Guard → courier");
  until("Waiting for confirmation");
  until("SAUCE received by guard");
});

test("a fresh approval after cancellation waits for the guard to return to their post", () => {
  const { delivery, review, execute, update, until } = fixture();
  review();
  update({ confirmation: undefined });
  delivery.advance(100);
  review();
  execute();
  update({ attempt: { status: "confirmed", transactions: [] } });
  expect(delivery.current().status).toBe("Returning token");
  expect(delivery.current().courier).toBeUndefined();
  until("Guard → courier");
  expect(delivery.current().guardPosition).toEqual(swapDeliveryPoints.guard);
  until("SAUCE received by guard");
});

test("an expired offer returns its token without creating a delivery", () => {
  const { delivery, review, update, until } = fixture();
  review();
  update({
    activeQuote: undefined,
    confirmation: undefined,
    quoteState: { status: "expired" },
  });
  expect(delivery.current().returningItem).toBe("HBAR");
  until("");
  expect(delivery.current().courier).toBeUndefined();
});

test("unknown outcomes stay at the seats and failures never fabricate a refund or output", () => {
  const { delivery, review, execute, update, until } = fixture();
  review();
  execute();
  update({
    attempt: { status: "unknown", message: "Check HashScan", transactions: [] },
  });
  until("Outcome unknown — check HashScan");
  delivery.advance(60_000);
  expect(delivery.current().courier).toMatchObject({
    seated: true,
    item: undefined,
  });
  expect(delivery.current().guardItem).toBeUndefined();
  update({
    attempt: { status: "failed", message: "Rejected", transactions: [] },
  });
  until("Swap failed — no output token");
  expect(delivery.current().courier?.item).toBeUndefined();
  until("Swap failed — check transaction details");
  expect(delivery.current().guardItem).toBeUndefined();
});

test("new attempts queue behind the returning courier without overwriting its token", () => {
  const { delivery, review, execute, update, until } = fixture();
  review();
  execute();
  update({ attempt: { status: "confirmed", transactions: [] } });
  until("Bringing back SAUCE");
  review();
  execute();
  update({
    attempt: { status: "failed", message: "Rejected", transactions: [] },
  });
  expect(delivery.current().courier?.item).toBe("SAUCE");
  until("SAUCE received by guard");
  until("Swap failed — check transaction details");
});

test("delivery endpoints and the token return point are reachable on the actual floor", () => {
  for (const destination of [
    ...Object.values(swapDeliveryPoints),
    { x: 80, y: 174 },
  ]) {
    expect(findFloorPath(swapDeliveryPoints.guard, destination)).not.toBeNull();
  }
});

test("the courier exits the main entrance and crosses the road to the open-air swap station", () => {
  expect(swapStation.x).toBeGreaterThan(393); // East edge of the driveway.
  const route = findFloorPath(
    swapDeliveryPoints.courier,
    swapDeliveryPoints.seat,
  );
  expect(route).not.toBeNull();
  const points: readonly Position[] = [
    swapDeliveryPoints.courier,
    ...(route ?? []),
  ];
  const crossingAt = (x: number) =>
    points.slice(1).filter((point, index) => {
      const previous = points[index];
      return (
        point.y === previous.y &&
        Math.min(point.x, previous.x) <= x &&
        Math.max(point.x, previous.x) >= x
      );
    });
  expect(crossingAt(341).length).toBeGreaterThan(0);
  for (const point of crossingAt(341)) {
    expect(point.y).toBeGreaterThanOrEqual(112);
    expect(point.y).toBeLessThan(121);
  }
  expect(crossingAt(371).length).toBeGreaterThan(0);
  // The old lower-right room remains inaccessible.
  expect(
    findFloorPath(swapDeliveryPoints.courier, { x: 250, y: 206 }),
  ).toBeNull();
});

test("the animated courier uses the station door and roadway on both the outbound and return trips", () => {
  const { delivery, review, execute, update, until } = fixture();
  const traceUntil = (status: string) => {
    const points: Position[] = [];
    for (let i = 0; i < 5000 && delivery.current().status !== status; i++) {
      const courier = delivery.current().courier;
      if (courier) points.push(courier.position);
      delivery.advance(20);
    }
    expect(delivery.current().status).toBe(status);
    const courier = delivery.current().courier;
    if (courier) points.push(courier.position);
    return points;
  };
  const assertDoorAndRoad = (points: Position[]) => {
    const doorCrossings = points.slice(1).filter((point, index) => {
      const previous = points[index];
      return (
        point.x > 393 &&
        point.y !== previous.y &&
        Math.min(point.y, previous.y) <= swapStation.y &&
        Math.max(point.y, previous.y) >= swapStation.y
      );
    });
    expect(doorCrossings.length).toBeGreaterThan(0);
    for (const crossing of doorCrossings)
      expect(crossing.x).toBe(swapSeats[1].x);
    for (const point of points) {
      if (point.x > 393 && point.y > 132 && point.y < swapStation.y + 4) {
        expect(point.x).toBe(swapSeats[1].x);
      }
    }
  };
  review();
  execute();
  assertDoorAndRoad(traceUntil("Dropping token into machine"));
  until("Waiting for confirmation");
  update({ attempt: { status: "confirmed", transactions: [] } });
  until("Bringing back SAUCE");
  assertDoorAndRoad(traceUntil("SAUCE received by guard"));
});

test("the machine blocks walking but all station seats and the interaction point are reachable", () => {
  expect(
    findFloorPath(swapDeliveryPoints.courier, {
      x: swapMachine.x + 10,
      y: swapMachine.y + 10,
    }),
  ).toBeNull();
  for (const destination of [...swapSeats, swapDeliveryPoints.counter]) {
    expect(
      findFloorPath(swapDeliveryPoints.courier, destination),
    ).not.toBeNull();
  }
  // No old room wall or door is needed to approach the station.
  expect(
    findFloorPath({ x: 372, y: 180 }, swapDeliveryPoints.counter),
  ).not.toBeNull();
});

test("the station cannot be entered across its side border or beside the door", () => {
  for (const destination of [
    { x: swapStation.x, y: swapDeliveryPoints.counter.y },
    { x: swapSeats[0].x, y: swapStation.y },
  ]) {
    expect(findFloorPath(swapDeliveryPoints.courier, destination)).toBeNull();
  }
  expect(
    findFloorPath(swapDeliveryPoints.courier, {
      x: swapSeats[1].x,
      y: swapStation.y + 2,
    }),
  ).not.toBeNull();
});

test("closing the depiction disconnects from the swap session", () => {
  const { delivery, listeners } = fixture();
  expect(listeners.size).toBe(1);
  delivery.close();
  expect(listeners.size).toBe(0);
});

test("waiting and skipped automatic entries do not await approval, while auto-running starts delivery", () => {
  const { delivery, update, until } = fixture();
  update({
    activeQuote: quote,
    quoteState: { status: "quoted", quote },
    attempt: { status: "waiting", message: "Waiting for another swap." },
  });
  expect(delivery.current().guardItem).toBeUndefined();
  expect(delivery.current().status).toBe("");

  update({
    attempt: { status: "skipped", message: "Auto-spend disabled." },
  });
  expect(delivery.current().guardItem).toBeUndefined();
  expect(delivery.current().status).toBe("");

  update({
    attempt: { status: "running", transactions: [] },
  });
  expect(delivery.current().status).toBe("Guard → courier");
  update({ attempt: { status: "confirmed", transactions: [] } });
  until("SAUCE received by guard");
});
