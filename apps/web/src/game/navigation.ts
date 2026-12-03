import type { Area, Position } from "./building";

export function createNavigation(
  { width, height }: { width: number; height: number },
  isWalkable: (position: Position) => boolean,
) {
  const positionAt = (cell: number): Position => ({
    x: cell % width,
    y: Math.floor(cell / width),
  });
  const walkable = Uint8Array.from({ length: width * height }, (_, cell) =>
    isWalkable(positionAt(cell)) ? 1 : 0,
  );

  function index({ x, y }: Position) {
    return Number.isInteger(x) &&
      Number.isInteger(y) &&
      x >= 0 &&
      x < width &&
      y >= 0 &&
      y < height
      ? y * width + x
      : -1;
  }

  function findPath(
    start: Position,
    destination: Position,
  ): readonly Position[] | null {
    const from = index(start);
    const to = index(destination);
    if (!walkable[from] || !walkable[to]) return null;

    // Cardinal steps keep interpolation from cutting past blocked corners.
    const previous = new Int32Array(walkable.length).fill(-1);
    const queue = new Int32Array(walkable.length);
    previous[from] = from;
    queue[0] = from;
    let tail = 1;
    for (let head = 0; head < tail && previous[to] === -1; head++) {
      const cell = queue[head];
      const x = cell % width;
      for (const neighbor of [
        x < width - 1 ? cell + 1 : -1,
        cell - width,
        cell + width,
        x > 0 ? cell - 1 : -1,
      ]) {
        if (!walkable[neighbor] || previous[neighbor] !== -1) continue;
        previous[neighbor] = cell;
        queue[tail++] = neighbor;
      }
    }
    if (previous[to] === -1) return null;

    const route: Position[] = [];
    let direction: number | undefined;
    for (let cell = to; cell !== from; cell = previous[cell]) {
      const step = cell - previous[cell];
      if (step !== direction) route.push(positionAt(cell));
      direction = step;
    }
    return route.reverse();
  }

  function* blockedAreas(): Iterable<Area> {
    for (let y = 0; y < height; y++) {
      let x = 0;
      while (x < width) {
        if (walkable[y * width + x]) {
          x++;
          continue;
        }
        const start = x++;
        while (x < width && !walkable[y * width + x]) x++;
        yield { x: start, y, width: x - start, height: 1 };
      }
    }
  }

  return { findPath, blockedAreas };
}
