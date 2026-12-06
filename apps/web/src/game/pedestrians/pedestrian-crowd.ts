import { Pedestrian, type PedestrianState } from "./pedestrian";
import { spawnNodes } from "./pedestrian-network";

export const maxPedestrians = 24;
export const defaultPedestrianCount = 20;
const personalSpace = 6;

function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

export type PedestrianCrowdOptions = Readonly<{
  count?: number;
  random?: () => number;
}>;

/**
 * Fixed-size ambient population. Instances are created once from distinct
 * spawn nodes and then reused for the whole session; nobody is recycled or
 * recreated as they travel.
 */
export class PedestrianCrowd {
  readonly #people: readonly Pedestrian[];

  constructor(options: PedestrianCrowdOptions = {}) {
    const random = options.random ?? Math.random;
    const requested = options.count ?? defaultPedestrianCount;
    const count = Math.max(0, Math.min(maxPedestrians, requested));
    const spawns = shuffled(spawnNodes, random).slice(0, count);
    this.#people = spawns.map(
      (node, index) => new Pedestrian(index, node.id, random),
    );
  }

  get population(): number {
    return this.#people.length;
  }

  get snapshot(): readonly PedestrianState[] {
    return this.#people.map((person) => person.state);
  }

  get debugPeople(): readonly Pedestrian[] {
    return this.#people;
  }

  advance(elapsedMs: number) {
    if (elapsedMs <= 0) return;
    for (const person of this.#people) person.advance(elapsedMs);
    this.#separate();
  }

  /**
   * Nudges walkers apart instead of stopping them: a blocked walker in a
   * narrow sidewalk would deadlock the whole crowd. Each pedestrian clamps the
   * nudge to its own route lane and rejects it off pavement, so personal space
   * can never push somebody onto a road.
   */
  #separate() {
    for (let a = 0; a < this.#people.length; a++) {
      for (let b = a + 1; b < this.#people.length; b++) {
        const first = this.#people[a];
        const second = this.#people[b];
        const dx = second.position.x - first.position.x;
        const dy = second.position.y - first.position.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= personalSpace || distance === 0) continue;
        // A seated walker cannot be pushed aside, so it stands up instead and
        // the normal nudge keeps the pair apart.
        if (first.activity === "sitting") first.standUp();
        if (second.activity === "sitting") second.standUp();
        const push = Math.min(0.6, (personalSpace - distance) / 2);
        const nx = dx / distance;
        const ny = dy / distance;
        first.nudge(-nx * push, -ny * push);
        second.nudge(nx * push, ny * push);
      }
    }
  }
}
