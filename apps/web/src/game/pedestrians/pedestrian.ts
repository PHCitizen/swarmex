import type { Position } from "../building/building";
import {
  type PedestrianAppearance,
  pedestrianAppearance,
} from "./pedestrian-appearance";
import {
  type Destination,
  type DestinationId,
  destinations,
  isCrossingEdge,
  isPedestrianGround,
  routeBetween,
  walkNode,
  walkNodePosition,
} from "./pedestrian-network";

export type PedestrianActivity = "walking" | "standing" | "sitting";

export type PedestrianState = Readonly<{
  id: number;
  name: string;
  appearance: PedestrianAppearance;
  position: Position;
  heading: Position;
  activity: PedestrianActivity;
  stride: -1 | 0 | 1;
  destination: DestinationId | null;
}>;

const names = [
  "Ada",
  "Bram",
  "Cass",
  "Dara",
  "Eli",
  "Fay",
  "Gus",
  "Hana",
  "Ivo",
  "Jun",
  "Kira",
  "Lars",
  "Mina",
  "Nils",
  "Orla",
  "Pip",
  "Quin",
  "Rhea",
  "Sol",
  "Tess",
] as const;

const minimumSpeed = 16;
const speedRange = 14;
const walkingSpeed = 1 / 1000; // px per ms, scaled by each pedestrian's speed
/** Furthest a separation nudge may push a walker off its route centerline. */
const maxNudgeDrift = 2.5;
/** Standing groups need more room than a walker in a narrow lane: two walkers
 * waiting at the same curb or bench are pushed apart further, still clamped to
 * the pavement by the ground check. */
const maxStandingDrift = 6;

function randomBetween(random: () => number, minimum: number, maximum: number) {
  return minimum + random() * (maximum - minimum);
}

function pick<T>(values: readonly T[], random: () => number): T {
  return values[
    Math.min(values.length - 1, Math.floor(random() * values.length))
  ];
}

function weightedDestination(random: () => number): Destination {
  const total = destinations.reduce(
    (sum, destination) => sum + destination.weight,
    0,
  );
  let roll = random() * total;
  for (const destination of destinations) {
    if (roll < destination.weight) return destination;
    roll -= destination.weight;
  }
  return destinations[0];
}

function headingForFacing(facing: "north" | "south" | "east" | "west") {
  switch (facing) {
    case "north":
      return { x: 0, y: -1 };
    case "south":
      return { x: 0, y: 1 };
    case "east":
      return { x: 1, y: 0 };
    case "west":
      return { x: -1, y: 0 };
  }
}

/**
 * One ambient city walker. Pure state: it owns a route over the waypoint graph
 * and advances without a renderer, so behaviour can be tested directly.
 */
export class Pedestrian {
  readonly id: number;
  readonly name: string;
  readonly appearance: PedestrianAppearance;
  readonly speed: number;

  readonly #random: () => number;
  #position: Position;
  #heading: Position = { x: 0, y: 1 };
  #activity: PedestrianActivity = "standing";
  #destination: DestinationId | null = null;
  #currentNode: string;
  #route: string[] = [];
  #dwellMs: number;
  #walkMs = 0;
  #strideOffset: number;
  #atNode = true;
  #waitedForCrossing = false;
  #crossingInProgress = false;

  constructor(id: number, spawnNodeId: string, random: () => number) {
    this.id = id;
    this.name = names[id % names.length];
    this.#random = random;
    this.appearance = pedestrianAppearance(random);
    this.speed = randomBetween(random, minimumSpeed, minimumSpeed + speedRange);
    this.#currentNode = spawnNodeId;
    this.#position = walkNodePosition(spawnNodeId);
    this.#dwellMs = randomBetween(random, 300, 3_500);
    this.#strideOffset = random() * 110;
  }

  get position(): Position {
    return this.#position;
  }

  get state(): PedestrianState {
    return {
      id: this.id,
      name: this.name,
      appearance: this.appearance,
      position: this.#position,
      heading: this.#heading,
      activity: this.#activity,
      stride: this.#stride,
      destination: this.#destination,
    };
  }

  get debugRoute() {
    return {
      currentNode: this.#currentNode,
      route: [...this.#route],
      atNode: this.#atNode,
      heading: this.#heading,
    };
  }

  get #stride(): -1 | 0 | 1 {
    if (this.#activity !== "walking") return 0;
    return Math.floor((this.#walkMs + this.#strideOffset) / 110) % 2 === 0
      ? 1
      : -1;
  }

  get activity(): PedestrianActivity {
    return this.#activity;
  }

  /**
   * Gives up a seat when somebody is already in personal space: two walkers
   * cannot share a bench, and a sitter cannot block a queue.
   */
  standUp() {
    if (this.#activity !== "sitting") return;
    this.#activity = "standing";
    this.#dwellMs = 220;
  }

  /**
   * Small nudge used by the crowd's personal-space pass. A walker only receives
   * the sideways component, and every nudge is clamped back into the lane of
   * the route segment being walked. This keeps a shuffling queue on an 8px
   * sidewalk from drifting onto a plaza or into a delivery lane, and stops a
   * crossing waiter from wandering down the curb before it steps off.
   */
  nudge(dx: number, dy: number) {
    if (this.#activity === "sitting") return;
    if (this.#activity === "walking") {
      const forward = dx * this.#heading.x + dy * this.#heading.y;
      dx -= forward * this.#heading.x;
      dy -= forward * this.#heading.y;
    }
    if (dx === 0 && dy === 0) return;
    const candidate = this.#clampToRoute({
      x: this.#position.x + dx,
      y: this.#position.y + dy,
    });
    if (isPedestrianGround(candidate)) this.#position = candidate;
  }

  /** Projects a nudged position back onto the current route segment. */
  #clampToRoute(candidate: Position): Position {
    const start = walkNodePosition(this.#currentNode);
    const nextId = this.#activity === "walking" ? this.#route[0] : undefined;
    const end = nextId ? walkNodePosition(nextId) : start;
    const spanX = end.x - start.x;
    const spanY = end.y - start.y;
    const lengthSquared = spanX * spanX + spanY * spanY;
    const raw =
      lengthSquared === 0
        ? 0
        : ((candidate.x - start.x) * spanX + (candidate.y - start.y) * spanY) /
          lengthSquared;
    const ratio = Math.max(0, Math.min(1, raw));
    const anchorX = start.x + spanX * ratio;
    const anchorY = start.y + spanY * ratio;
    const offsetX = candidate.x - anchorX;
    const offsetY = candidate.y - anchorY;
    const drift = Math.hypot(offsetX, offsetY);
    const limit =
      this.#activity === "standing" ? maxStandingDrift : maxNudgeDrift;
    if (drift <= limit) return candidate;
    return {
      x: anchorX + (offsetX / drift) * limit,
      y: anchorY + (offsetY / drift) * limit,
    };
  }

  advance(elapsedMs: number) {
    if (elapsedMs <= 0) return;
    if (this.#activity !== "walking") {
      this.#dwellMs -= elapsedMs;
      if (this.#dwellMs > 0) return;
      // A crossing pause keeps its route and resumes rather than planning a
      // brand-new trip from the curb.
      if (this.#route.length > 0) {
        this.#activity = "walking";
        this.#walkMs = 0;
        // Start the next leg from the node, not from wherever personal space
        // nudged the walker while it waited.
        this.#snapToNode();
        return;
      }
      this.#beginTrip();
      return;
    }

    this.#walkMs += elapsedMs;
    let budget = this.speed * walkingSpeed * elapsedMs;
    while (budget > 0 && this.#route.length > 0) {
      const target = walkNode(this.#route[0]);
      const crossing = isCrossingEdge(this.#currentNode, target.id);
      if (this.#atNode && crossing && !this.#waitedForCrossing) {
        this.#activity = "standing";
        this.#dwellMs = randomBetween(this.#random, 450, 1_200);
        this.#waitedForCrossing = true;
        return;
      }
      if (this.#atNode && crossing) this.#crossingInProgress = true;

      const dx = target.x - this.#position.x;
      const dy = target.y - this.#position.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= budget) {
        this.#position = { x: target.x, y: target.y };
        this.#currentNode = target.id;
        this.#atNode = true;
        if (this.#crossingInProgress) {
          this.#crossingInProgress = false;
          this.#waitedForCrossing = false;
        }
        this.#route.shift();
        budget -= distance;
        if (this.#route.length === 0) this.#arrive(target);
      } else {
        this.#heading = { x: dx / distance, y: dy / distance };
        this.#position = {
          x: this.#position.x + this.#heading.x * budget,
          y: this.#position.y + this.#heading.y * budget,
        };
        this.#atNode = false;
        budget = 0;
      }
    }
  }

  /** Returns a walker to the exact node it is standing on. */
  #snapToNode() {
    if (!this.#atNode) return;
    this.#position = walkNodePosition(this.#currentNode);
  }

  #beginTrip() {
    let destination = weightedDestination(this.#random);
    let target = pick(destination.nodes, this.#random);
    // Never choose the node the pedestrian is already occupying.
    for (
      let attempt = 0;
      attempt < 6 && target === this.#currentNode;
      attempt++
    ) {
      destination = weightedDestination(this.#random);
      target = pick(destination.nodes, this.#random);
    }
    if (target === this.#currentNode) {
      const elsewhere = destinations.find((candidate) =>
        candidate.nodes.some((node) => node !== this.#currentNode),
      );
      if (!elsewhere) return;
      destination = elsewhere;
      target =
        elsewhere.nodes.find((node) => node !== this.#currentNode) ??
        elsewhere.nodes[0];
    }

    const route = routeBetween(this.#currentNode, target);
    if (!route) {
      this.#dwellMs = 600;
      return;
    }
    this.#destination = destination.id;
    this.#route = route.slice(1);
    this.#activity = "walking";
    this.#walkMs = 0;
    this.#atNode = true;
    this.#waitedForCrossing = false;
    this.#crossingInProgress = false;
    this.#snapToNode();
    if (this.#route.length === 0) this.#arrive(walkNode(target));
  }

  #arrive(node: ReturnType<typeof walkNode>) {
    this.#activity = node.kind === "bench" ? "sitting" : "standing";
    if (node.facing) this.#heading = headingForFacing(node.facing);
    this.#dwellMs =
      node.kind === "bench"
        ? randomBetween(this.#random, 5_000, 12_000)
        : randomBetween(this.#random, 1_500, 6_000);
  }
}
