import type { Position } from "../building/building";
import { Car, type CarState } from "./car";
import { carRoutes } from "./traffic-routes";

export const defaultCarCount = 5;

export type TrafficOptions = Readonly<{
  count?: number;
  random?: () => number;
}>;

/**
 * Fixed pool of ambient cars. Cars are created once and drive their posted
 * routes forever; nothing is spawned or destroyed while the city is running.
 */
export class Traffic {
  readonly #cars: readonly Car[];

  constructor(options: TrafficOptions = {}) {
    const random = options.random ?? Math.random;
    const count = Math.max(0, options.count ?? defaultCarCount);
    this.#cars = Array.from({ length: count }, (_, index) => {
      const route = carRoutes[index % carRoutes.length];
      // Spread the cars around each route so they never start stacked.
      const spread = Math.floor(index / carRoutes.length);
      const seed = random() * 180;
      return new Car(index, route, spread * 210 + seed, random);
    });
  }

  get population(): number {
    return this.#cars.length;
  }

  get snapshot(): readonly CarState[] {
    return this.#cars.map((car) => car.state);
  }

  get debugCars(): readonly Car[] {
    return this.#cars;
  }

  advance(elapsedMs: number, walkers: readonly Position[] = []): void {
    if (elapsedMs <= 0) return;
    for (const car of this.#cars) car.advance(elapsedMs, walkers, this.#cars);
  }
}
