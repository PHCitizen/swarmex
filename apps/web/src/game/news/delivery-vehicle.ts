import type { Position } from "../building/building";
import type { DeliveryRoute } from "./city-layout";
import type { DeliveryTraffic } from "./delivery-traffic";

export type DeliveryVehicleOptions = Readonly<{
  id: number;
  sourceUrl: string;
  title: string;
  accent: number;
  route: DeliveryRoute;
  startDelayMs?: number;
  speed?: number;
  dwellMs?: number;
  traffic?: DeliveryTraffic;
}>;

const defaultSpeed = 0.085; // world units per millisecond
const defaultDwellMs = 1_200;

function distance(from: Position, to: Position): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

function direction(from: Position, to: Position): Position {
  return {
    x: Math.sign(to.x - from.x),
    y: Math.sign(to.y - from.y),
  };
}

/**
 * Drives one delivery loop: out from an outlet bay, a pause at the mailbox,
 * then back to the exact bay where it started. Pure state so tests can step it
 * without a renderer.
 */
export class DeliveryVehicle {
  readonly id: number;
  readonly sourceUrl: string;
  readonly title: string;
  readonly accent: number;

  readonly #waypoints: readonly Position[];
  readonly #dwellIndex: number;
  readonly #speed: number;
  readonly #dwellMs: number;
  readonly #reservation?: ReturnType<DeliveryTraffic["reserve"]>;

  #next = 1;
  #progress = 0;
  #segmentLength: number;
  #position: Position;
  #heading: Position;
  #waitMs: number;
  #dwellRemainingMs = 0;
  #delivering = false;
  #done = false;

  constructor(options: DeliveryVehicleOptions) {
    this.id = options.id;
    this.sourceUrl = options.sourceUrl;
    this.title = options.title;
    this.accent = options.accent;
    this.#waypoints = options.route.waypoints;
    this.#dwellIndex = options.route.dwellIndex;
    this.#speed = options.speed ?? defaultSpeed;
    this.#dwellMs = options.dwellMs ?? defaultDwellMs;
    this.#reservation = options.traffic?.reserve();
    this.#waitMs = options.startDelayMs ?? 0;
    this.#position = this.#waypoints[0];
    this.#segmentLength = distance(
      this.#waypoints[0],
      this.#waypoints[1] ?? this.#waypoints[0],
    );
    this.#heading = direction(
      this.#position,
      this.#waypoints[1] ?? this.#position,
    );
  }

  get position(): Position {
    return this.#position;
  }

  get heading(): Position {
    return this.#heading;
  }

  get delivering(): boolean {
    return this.#delivering;
  }

  get done(): boolean {
    return this.#done;
  }

  get waiting(): boolean {
    return this.#waitMs > 0 || !(this.#reservation?.isActive() ?? true);
  }

  /**
   * Advances the loop. Returns true on the single tick the vehicle reaches the
   * mailbox, so the city can publish the delivered headline exactly once.
   */
  advance(elapsedMs: number): boolean {
    if (this.#done) return false;
    if (!(this.#reservation?.isActive() ?? true)) return false;
    if (this.#waitMs > 0) {
      this.#waitMs = Math.max(0, this.#waitMs - elapsedMs);
      return false;
    }
    if (this.#dwellRemainingMs > 0) {
      this.#dwellRemainingMs = Math.max(0, this.#dwellRemainingMs - elapsedMs);
      if (this.#dwellRemainingMs === 0) {
        this.#delivering = false;
        this.#beginNextSegment();
      }
      return false;
    }

    let budget = this.#speed * elapsedMs;
    while (budget > 0 && !this.#done) {
      const target = this.#waypoints[this.#next];
      const remaining = this.#segmentLength - this.#progress;
      if (budget < remaining) {
        this.#progress += budget;
        this.#position = {
          x:
            this.#waypoints[this.#next - 1].x +
            (target.x - this.#waypoints[this.#next - 1].x) *
              (this.#progress / this.#segmentLength),
          y:
            this.#waypoints[this.#next - 1].y +
            (target.y - this.#waypoints[this.#next - 1].y) *
              (this.#progress / this.#segmentLength),
        };
        return false;
      }

      budget -= remaining;
      this.#position = target;
      if (this.#next === this.#dwellIndex && !this.#delivering) {
        this.#delivering = true;
        this.#dwellRemainingMs = this.#dwellMs;
        return true;
      }
      if (this.#next >= this.#waypoints.length - 1) {
        this.#done = true;
        this.#reservation?.release();
        return false;
      }
      this.#beginNextSegment();
    }
    return false;
  }

  #beginNextSegment(): void {
    const from = this.#waypoints[this.#next];
    this.#next += 1;
    const to = this.#waypoints[this.#next];
    this.#progress = 0;
    this.#segmentLength = distance(from, to);
    this.#heading = direction(from, to);
  }
}
