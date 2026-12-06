import type { Position } from "../building/building";
import {
  type CarRoute,
  headingAlongRoute,
  pointAlongRoute,
  routeLength,
} from "./traffic-routes";

export type CarKind = "hatch" | "taxi" | "van" | "truck";

export type CarAppearance = Readonly<{
  kind: CarKind;
  body: number;
  roof: number;
}>;

export type CarState = Readonly<{
  id: number;
  appearance: CarAppearance;
  position: Position;
  heading: Position;
  speed: number;
  /** 0 while the car eases in or out at the map edge. */
  alpha: number;
}>;

const bodies = [0xf47b68, 0x79dec8, 0xa8adff, 0xffbf53, 0x8ed1ff, 0xe9f5f2];
const roofs: Record<CarKind, number> = {
  hatch: 0xe9f5f2,
  taxi: 0xffbf53,
  van: 0x33495a,
  truck: 0x2f3f4c,
};

const layouts: readonly { kind: CarKind; length: number; width: number }[] = [
  { kind: "hatch", length: 22, width: 11 },
  { kind: "taxi", length: 22, width: 11 },
  { kind: "van", length: 26, width: 12 },
  { kind: "truck", length: 30, width: 13 },
];

/** Half-width used when checking whether a walker blocks this vehicle. */
const carHalfWidth = 8;
const personalYieldRadius = 11;
const lookAheadStep = 7;
const lookAheadSteps = 6;

function randomBetween(random: () => number, minimum: number, maximum: number) {
  return minimum + random() * (maximum - minimum);
}

/**
 * One ambient vehicle. It owns a route distance and a speed, so its behaviour
 * is pure state a test can drive: no scene, no sprites, no timers.
 */
export class Car {
  readonly id: number;
  readonly appearance: CarAppearance;
  readonly length: number;
  readonly width: number;
  readonly route: CarRoute;
  readonly #routeLength: number;
  readonly #cruise: number;

  #distance: number;
  #speed = 0;
  #position: Position;
  #heading: Position;

  constructor(
    id: number,
    route: CarRoute,
    distance: number,
    random: () => number,
  ) {
    this.id = id;
    this.route = route;
    this.#routeLength = routeLength(route);
    const layout =
      layouts[(id + Math.floor(random() * layouts.length)) % layouts.length];
    this.appearance = {
      kind: layout.kind,
      body: bodies[Math.floor(random() * bodies.length)],
      roof: roofs[layout.kind],
    };
    this.length = layout.length;
    this.width = layout.width;
    this.#cruise = randomBetween(random, 34, 52);
    this.#speed = this.#cruise * randomBetween(random, 0.5, 1);
    this.#distance = distance % Math.max(1, this.#routeLength);
    this.#position = pointAlongRoute(route, this.#distance);
    this.#heading = headingAlongRoute(route, this.#distance);
  }

  get position(): Position {
    return this.#position;
  }

  get distance(): number {
    return this.#distance;
  }

  get state(): CarState {
    return {
      id: this.id,
      appearance: this.appearance,
      position: this.#position,
      heading: this.#heading,
      speed: this.#speed,
      alpha: this.alpha,
    };
  }

  /** Cars fade at the frame edge so a wrap is never a visible pop. */
  get alpha(): number {
    const edge = 26;
    const travelled = this.#distance;
    const remaining = this.#routeLength - travelled;
    const fade = Math.min(1, Math.min(travelled, remaining) / edge);
    return Math.max(0, fade);
  }

  get isStopped(): boolean {
    return this.#speed < 1.5;
  }

  /**
   * @param walkers pedestrian positions: a car yields at any painted crossing.
   * @param traffic other cars, used to keep a gap on the same route.
   */
  advance(
    elapsedMs: number,
    walkers: readonly Position[],
    traffic: readonly Car[],
  ): void {
    if (elapsedMs <= 0) return;
    const dt = Math.min(120, elapsedMs);
    const target = this.#freeSpeed(walkers, traffic);
    // Brake harder than we accelerate: a car must never clip a walker.
    const blend =
      target < this.#speed ? Math.min(1, dt / 110) : Math.min(1, dt / 420);
    this.#speed += (target - this.#speed) * blend;
    this.#distance =
      (this.#distance + (this.#speed * dt) / 1000) % this.#routeLength;
    this.#position = pointAlongRoute(this.route, this.#distance);
    this.#heading = headingAlongRoute(this.route, this.#distance);
  }

  #freeSpeed(walkers: readonly Position[], traffic: readonly Car[]): number {
    // Cars keep their distance from each other on the same route.
    let gap = Number.POSITIVE_INFINITY;
    for (const other of traffic) {
      if (other === this || other.route.id !== this.route.id) continue;
      const ahead =
        (other.distance - this.#distance + this.#routeLength) %
        this.#routeLength;
      if (ahead > 0 && ahead < gap) gap = ahead;
    }
    const safeGap = this.length + 10;
    if (gap < safeGap) return 0;
    if (gap < safeGap * 2) return this.#cruise * 0.45;

    // Then pedestrians on a crossing: scan the road just ahead of the bonnet.
    for (let step = 1; step <= lookAheadSteps; step++) {
      const probe = pointAlongRoute(
        this.route,
        (this.#distance + this.length / 2 + step * lookAheadStep) %
          this.#routeLength,
      );
      for (const walker of walkers) {
        if (
          Math.abs(walker.x - probe.x) <= carHalfWidth &&
          Math.abs(walker.y - probe.y) <= personalYieldRadius
        ) {
          return 0;
        }
      }
    }
    return this.#cruise;
  }
}
