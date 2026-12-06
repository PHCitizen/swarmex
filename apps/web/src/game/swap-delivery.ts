import type { SwapQuote } from "@swarmex/saucerswap";
import type { SwapEntries, SwapEntriesView } from "../swap/swap-entries";
import type { Attempt, SwapSessionState } from "../swap/swap-session";
import { type Position, swapDeliveryPoints } from "./building/building";
import {
  findFloorPath,
  findSwapDeliveryPath,
} from "./building/building-navigation";

type Phase =
  | "handoff"
  | "outbound"
  | "deposit"
  | "queue"
  | "waiting"
  | "returning"
  | "received";
type Delivery = {
  entryId: string;
  quote: SwapQuote;
  outcome?: Attempt["status"];
  phase: Phase;
  position: Position;
  route: Position[];
  remaining: number;
};

export type SwapDeliveryView = Readonly<{
  guardPosition: Position;
  guardWalking: boolean;
  guardItem?: string;
  returningItem?: string;
  courier?: Readonly<{
    position: Position;
    walking: boolean;
    seated: boolean;
    item?: string;
  }>;
  status: string;
}>;

function followRoute(
  position: Position,
  route: Position[],
  elapsedMs: number,
): Position {
  let distance = Math.max(0, elapsedMs) * 0.075;
  while (route.length) {
    const next = route[0];
    const dx = next.x - position.x;
    const dy = next.y - position.y;
    const length = Math.hypot(dx, dy);
    if (length > distance) {
      return {
        x: position.x + (dx / length) * distance,
        y: position.y + (dy / length) * distance,
      };
    }
    position = next;
    route.shift();
    distance -= length;
  }
  return position;
}

/** A read-only depiction: never authorizes, delays, or executes a transaction. */
export class SwapDelivery {
  readonly #unsubscribe: () => void;
  readonly #deliveries: Delivery[] = [];
  #previous?: SwapEntriesView;
  #preview?: SwapQuote;
  readonly #dismissed = new Set<string>();
  #returningItem?: string;
  #guardPosition: Position = swapDeliveryPoints.guard;
  #guardRoute: Position[] = [];
  #guardReturn?: "deposit" | "home";

  constructor(source: Pick<SwapEntries, "current" | "subscribe">) {
    const sync = () => this.#sync(source.current());
    this.#unsubscribe = source.subscribe(sync);
    sync();
  }

  #sync(view: SwapEntriesView) {
    const previousView = this.#previous;
    this.#previous = view;
    for (const [index, { id, state }] of view.entries.entries()) {
      const previous = previousView?.entries[index];
      const previousState = previous?.id === id ? previous.state : undefined;
      if (state === previousState) continue;
      this.#syncAttempt(id, state, previousState?.attempt);
      this.#syncDismissal(id, state, previousState);
    }

    const selected = view.selected;
    const dismissed = selected && this.#dismissed.has(selected.id);
    if (
      dismissed &&
      selected.id === previousView?.selected?.id &&
      selected.state.attempt?.status !== "running" &&
      this.#preview
    ) {
      this.#returningItem = this.#preview.from;
      this.#guardReturn = "deposit";
      this.#guardRoute = [
        ...(findFloorPath(this.#guardPosition, { x: 80, y: 174 }) ?? []),
      ];
    }
    this.#preview =
      dismissed || selected?.state.attempt
        ? undefined
        : selected?.state.activeQuote;
  }

  #syncAttempt(id: string, state: SwapSessionState, previous?: Attempt) {
    if (!state.attempt || state.attempt === previous) return;
    if (
      state.attempt.status === "running" &&
      previous?.status !== "running" &&
      state.activeQuote
    ) {
      this.#deliveries.push({
        entryId: id,
        quote: state.activeQuote,
        outcome: "running",
        phase: "handoff",
        position: swapDeliveryPoints.courier,
        route: [],
        remaining: 600,
      });
      return;
    }

    const delivery = this.#deliveries
      .filter(({ entryId }) => entryId === id)
      .at(-1);
    if (delivery) delivery.outcome = state.attempt.status;
  }

  #syncDismissal(
    id: string,
    state: SwapSessionState,
    previous?: SwapSessionState,
  ) {
    if (
      state.attempt?.status === "running" ||
      state.attempt?.status === "waiting" ||
      state.attempt?.status === "skipped" ||
      (previous?.confirmation && !state.confirmation) ||
      (previous?.activeQuote && !state.activeQuote)
    ) {
      this.#dismissed.add(id);
    } else if (
      (state.quoteState.status === "loading" &&
        previous?.quoteState.status !== "loading") ||
      (state.confirmation && !previous?.confirmation)
    ) {
      this.#dismissed.delete(id);
    }
  }

  #travel(delivery: Delivery, phase: Phase, destination: Position) {
    const route = findSwapDeliveryPath(delivery.position, destination);
    if (!route) throw new Error("Swap delivery destination is unreachable");
    delivery.phase = phase;
    delivery.route = [...route];
  }

  advance(elapsedMs: number) {
    if (this.#guardReturn) {
      this.#guardPosition = followRoute(
        this.#guardPosition,
        this.#guardRoute,
        elapsedMs,
      );
      if (!this.#guardRoute.length) {
        if (this.#guardReturn === "deposit") {
          this.#returningItem = undefined;
          this.#guardReturn = "home";
          this.#guardRoute = [
            ...(findFloorPath(this.#guardPosition, swapDeliveryPoints.guard) ??
              []),
          ];
        } else {
          this.#guardReturn = undefined;
        }
      }
      return;
    }
    const delivery = this.#deliveries[0];
    if (!delivery) return;

    // Consume one animation step per frame so even an instant receipt has a
    // visible deposit, seat, and handback. Chain outcomes remain authoritative.
    if (delivery.route.length) {
      delivery.position = followRoute(
        delivery.position,
        delivery.route,
        elapsedMs,
      );
      return;
    }
    delivery.remaining -= Math.max(0, elapsedMs);
    if (delivery.remaining > 0) return;
    switch (delivery.phase) {
      case "handoff":
        this.#travel(delivery, "outbound", swapDeliveryPoints.counter);
        break;
      case "outbound":
        delivery.phase = "deposit";
        delivery.remaining = 500;
        break;
      case "deposit":
        this.#travel(delivery, "queue", swapDeliveryPoints.seat);
        break;
      case "queue":
        delivery.phase = "waiting";
        delivery.remaining = 700;
        break;
      case "waiting":
        if (delivery.outcome && delivery.outcome !== "running") {
          // Unknown is deliberately left at the confirmation seats: no claimed
          // refund or output token until the chain outcome is known.
          if (delivery.outcome !== "unknown") {
            this.#travel(delivery, "returning", swapDeliveryPoints.courier);
          }
        }
        break;
      case "returning":
        delivery.phase = "received";
        delivery.remaining = 900;
        break;
      case "received":
        this.#deliveries.shift();
        break;
    }
  }

  current(): SwapDeliveryView {
    const delivery = this.#deliveries[0];
    if (!delivery || this.#guardReturn) {
      return {
        guardPosition: this.#guardPosition,
        guardWalking: this.#guardRoute.length > 0,
        guardItem: this.#guardReturn ? undefined : this.#preview?.from,
        returningItem: this.#returningItem,
        status: this.#guardReturn
          ? "Returning token"
          : this.#preview
            ? "Awaiting your approval"
            : "",
      };
    }
    const success = delivery.outcome === "confirmed";
    const received = delivery.phase === "received";
    const returning = delivery.phase === "returning";
    const item =
      delivery.phase === "outbound"
        ? delivery.quote.from
        : returning && success
          ? delivery.quote.to
          : undefined;
    const status = {
      handoff: "Guard → courier",
      outbound: `Delivering ${delivery.quote.from}`,
      deposit: "Dropping token into machine",
      queue: "Taking a confirmation seat",
      waiting:
        delivery.outcome === "unknown"
          ? "Outcome unknown — check HashScan"
          : "Waiting for confirmation",
      returning: success
        ? `Bringing back ${delivery.quote.to}`
        : "Swap failed — no output token",
      received: success
        ? `${delivery.quote.to} received by guard`
        : "Swap failed — check transaction details",
    }[delivery.phase];
    return {
      guardPosition: this.#guardPosition,
      guardWalking: this.#guardRoute.length > 0,
      guardItem:
        delivery.phase === "handoff"
          ? delivery.quote.from
          : received && success
            ? delivery.quote.to
            : undefined,
      courier: {
        position: delivery.position,
        walking: delivery.route.length > 0,
        seated: delivery.phase === "waiting",
        item,
      },
      status,
    };
  }

  close() {
    this.#unsubscribe();
  }
}
