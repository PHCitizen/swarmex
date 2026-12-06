import type { Position } from "../building/building";

// Clear the longest sprite dimension, with room for rounding during turns.
const clearance = 21;
const epsilon = 1e-8;

type Car = Readonly<{
  position: Position;
  waypoints: readonly Position[];
  next: number;
}>;

/** Stop before the first obstacle anywhere along this axis-aligned step. */
function openRoad(
  from: Position,
  to: Position,
  others: Iterable<Car>,
): Position {
  const axis = from.x === to.x ? "y" : "x";
  const cross = axis === "x" ? "y" : "x";
  const direction = Math.sign(to[axis] - from[axis]);
  if (!direction) return to;
  let limit = direction * to[axis];
  for (const { position } of others) {
    if (Math.abs(position[cross] - from[cross]) >= clearance - epsilon)
      continue;
    const ahead = direction * (position[axis] - from[axis]);
    if (Math.abs(position[axis] - from[axis]) < clearance - epsilon)
      return from;
    if (ahead > 0)
      limit = Math.min(limit, direction * position[axis] - clearance);
  }
  if (limit === direction * to[axis]) return to;
  if (limit <= direction * from[axis] + epsilon) return from;
  return { ...from, [axis]: direction * limit };
}

/** Check that cars can still clear shared approaches without reversing. */
function canClear(cars: Map<symbol, Car>): boolean {
  while (cars.size) {
    let progressed = false;
    for (const [id, car] of cars) {
      const others = [...cars]
        .filter(([key]) => key !== id)
        .map(([, other]) => other);
      let { position, next } = car;
      while (next < car.waypoints.length) {
        const target = car.waypoints[next];
        const stop = openRoad(position, target, others);
        if (stop.x !== position.x || stop.y !== position.y) progressed = true;
        position = stop;
        if (stop !== target) break;
        next++;
      }
      if (next === car.waypoints.length) {
        cars.delete(id);
        progressed = true;
      } else {
        cars.set(id, { ...car, position, next });
      }
    }
    if (!progressed) return false;
  }
  return true;
}

/** Shared occupancy, not a trip reservation. The first obstructed car yields. */
export class DeliveryTraffic {
  readonly #cars = new Map<symbol, Car>();

  track(waypoints: readonly Position[]) {
    const id = Symbol();
    return {
      move: (from: Position, to: Position, next: number): Position => {
        const others = [...this.#cars]
          .filter(([key]) => key !== id)
          .map(([, car]) => car);
        const position = openRoad(from, to, others);
        if (position === from) return from;
        const moved = { position, waypoints, next };
        if (others.length) {
          const trial = new Map(this.#cars);
          trial.set(id, moved);
          // Start with this car so the look-ahead can finish clearing the
          // crossing it just entered before newly unblocked cars follow.
          for (const [key, car] of trial) {
            if (key === id) break;
            trial.delete(key);
            trial.set(key, car);
          }
          // Don't take a step that would leave cars trapping one another at a
          // crossing or either end of a narrow, two-way approach.
          if (!canClear(trial)) return from;
        }
        this.#cars.set(id, moved);
        return position;
      },
      leave: () => this.#cars.delete(id),
    };
  }
}
