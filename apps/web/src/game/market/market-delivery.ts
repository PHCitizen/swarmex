import type { AppEvent } from "../../app-event";
import { swapStation } from "../building/building";
import { coinGeckoSlot } from "../news/city-layout";
import { DeliveryTraffic } from "../news/delivery-traffic";
import { DeliveryVehicle } from "../news/delivery-vehicle";
import {
  type NewsCitySnapshot,
  type NewsOutlet,
  outletArea,
} from "../news/news-city";
import { outletAppearance } from "../news/outlet-appearance";
import { marketDeliveryRoute } from "./market-route";

const appearance = {
  ...outletAppearance("CoinGecko", coinGeckoSlot.side),
  // Fill the dedicated parcel instead of using a random news-outlet footprint.
  width: 108,
  depth: swapStation.y + swapStation.height - coinGeckoSlot.frontEdge,
  accent: 0x8dc63f,
};

/** Market activity reuses the delivery artwork, not news/mailbox behavior. */
export class MarketDelivery {
  constructor(private readonly traffic = new DeliveryTraffic()) {}

  readonly outlet: NewsOutlet = {
    sourceUrl: "https://api.coingecko.com",
    displayName: "CoinGecko",
    slot: coinGeckoSlot,
    appearance,
    area: outletArea(appearance, coinGeckoSlot),
    // Center the combined nameplate + logo, rather than the nameplate alone.
    signOffsetY: -12,
  };
  #vehicles: DeliveryVehicle[] = [];
  #nextId = 1;

  connect(events: Pick<AppEvent, "addEventListener">): () => void {
    return events.addEventListener("market:requested", () => {
      this.#vehicles.push(
        new DeliveryVehicle({
          id: this.#nextId++,
          sourceUrl: this.outlet.sourceUrl,
          title: "",
          accent: appearance.accent,
          route: marketDeliveryRoute,
          traffic: this.traffic,
        }),
      );
    });
  }

  advance(elapsedMs: number): void {
    for (const vehicle of this.#vehicles) vehicle.advance(elapsedMs);
    this.#vehicles = this.#vehicles.filter((vehicle) => !vehicle.done);
  }

  get snapshot(): NewsCitySnapshot {
    return {
      outlets: [this.outlet],
      vehicles: this.#vehicles.map((vehicle) => ({
        id: vehicle.id,
        sourceUrl: vehicle.sourceUrl,
        accent: vehicle.accent,
        position: vehicle.position,
        heading: vehicle.heading,
        delivering: vehicle.delivering,
        waiting: vehicle.waiting,
      })),
      delivered: null,
    };
  }
}
