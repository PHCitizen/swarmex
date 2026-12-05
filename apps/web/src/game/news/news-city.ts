import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../app-event";
import type { Area, Position } from "../building/building";
import {
  deliveryRoute,
  northFrontEdge,
  type OutletSlot,
  outletSlots,
  southFrontEdge,
} from "./city-layout";
import { DeliveryVehicle } from "./delivery-vehicle";
import { type OutletAppearance, outletAppearance } from "./outlet-appearance";

export const deliveryVisibleMs = 8_000;

export type NewsOutlet = Readonly<{
  sourceUrl: string;
  displayName: string;
  slot: OutletSlot;
  appearance: OutletAppearance;
  area: Area;
}>;

export type VehicleState = Readonly<{
  id: number;
  sourceUrl: string;
  accent: number;
  position: Position;
  heading: Position;
  delivering: boolean;
}>;

export type DeliveredNews = Readonly<{
  title: string;
  displayName: string;
  ageMs: number;
}>;

export type NewsCitySnapshot = Readonly<{
  outlets: readonly NewsOutlet[];
  vehicles: readonly VehicleState[];
  delivered: DeliveredNews | null;
}>;

/** The footprint of an outlet within its plot, front edge facing the avenue. */
export function outletArea(
  appearance: OutletAppearance,
  slot: OutletSlot,
): Area {
  const x = slot.centerX - appearance.width / 2;
  return slot.side === "north"
    ? {
        x,
        y: northFrontEdge - appearance.depth,
        width: appearance.width,
        height: appearance.depth,
      }
    : {
        x,
        y: southFrontEdge,
        width: appearance.width,
        height: appearance.depth,
      };
}

/**
 * Session-only city state. The first News Item from a source creates its
 * outlet; later items reuse it. Duplicate `(sourceUrl, identity)` pairs never
 * spawn a second vehicle, even if a transport retries a frame.
 */
export class NewsCity {
  readonly #outlets = new Map<string, NewsOutlet>();
  readonly #seen = new Set<string>();
  #vehicles: DeliveryVehicle[] = [];
  #nextVehicleId = 1;
  #delivered: DeliveredNews | null = null;

  connect(events: Pick<AppEvent, "addEventListener">): () => void {
    return events.addEventListener("news:item", (event) =>
      this.#receive(event),
    );
  }

  advance(elapsedMs: number): void {
    for (const vehicle of this.#vehicles) {
      if (vehicle.advance(elapsedMs)) {
        const outlet = this.#outlets.get(vehicle.sourceUrl);
        this.#delivered = {
          title: vehicle.title,
          displayName: outlet?.displayName ?? "",
          ageMs: 0,
        };
      }
    }
    this.#vehicles = this.#vehicles.filter((vehicle) => !vehicle.done);
    if (this.#delivered) {
      const ageMs = this.#delivered.ageMs + elapsedMs;
      this.#delivered =
        ageMs >= deliveryVisibleMs ? null : { ...this.#delivered, ageMs };
    }
  }

  get outlets(): readonly NewsOutlet[] {
    return [...this.#outlets.values()];
  }

  get vehicles(): readonly VehicleState[] {
    return this.#vehicles.map((vehicle) => ({
      id: vehicle.id,
      sourceUrl: vehicle.sourceUrl,
      accent: vehicle.accent,
      position: vehicle.position,
      heading: vehicle.heading,
      delivering: vehicle.delivering,
    }));
  }

  get delivered(): DeliveredNews | null {
    return this.#delivered;
  }

  get snapshot(): NewsCitySnapshot {
    return {
      outlets: this.outlets,
      vehicles: this.vehicles,
      delivered: this.#delivered,
    };
  }

  #receive(event: Extract<Events, { type: "news:item" }>): void {
    const key = `${event.sourceUrl}\u0000${event.identity}`;
    if (this.#seen.has(key)) return;
    this.#seen.add(key);

    const outlet = this.#outletFor(event.sourceUrl, event.sourceDisplayName);
    if (!outlet) return;
    this.#vehicles.push(
      new DeliveryVehicle({
        id: this.#nextVehicleId++,
        sourceUrl: outlet.sourceUrl,
        title: event.title,
        accent: outlet.appearance.accent,
        route: deliveryRoute(outlet.slot),
        // A first-poll batch can contain several items; stagger departures so
        // queued vehicles do not stack on top of each other at the bay.
        startDelayMs: Math.min(this.#vehicles.length, 5) * 450,
      }),
    );
  }

  #outletFor(sourceUrl: string, displayName: string): NewsOutlet | undefined {
    const existing = this.#outlets.get(sourceUrl);
    if (existing) return existing;
    const slot = outletSlots[this.#outlets.size];
    if (!slot) return undefined;
    const appearance = outletAppearance(displayName, slot.side);
    const outlet: NewsOutlet = {
      sourceUrl,
      displayName,
      slot,
      appearance,
      area: outletArea(appearance, slot),
    };
    this.#outlets.set(sourceUrl, outlet);
    return outlet;
  }
}
