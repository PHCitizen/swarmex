import { expect, test } from "@playwright/test";
import { createNavigation } from "../src/game/building/navigation";

test("the obstacle mask and routes agree about a wall and its gap", () => {
  // The middle column is blocked except at (2, 1).
  const { blockedAreas, findPath } = createNavigation(
    { width: 5, height: 3 },
    ({ x, y }) => x !== 2 || y === 1,
  );

  expect([...blockedAreas()]).toEqual([
    { x: 2, y: 0, width: 1, height: 1 },
    { x: 2, y: 2, width: 1, height: 1 },
  ]);
  expect(findPath({ x: 1, y: 1 }, { x: 3, y: 1 })).toEqual([{ x: 3, y: 1 }]);
  expect(findPath({ x: 1, y: 1 }, { x: 2, y: 0 })).toBeNull();
});

test("adjacent blocked cells form a single span without swallowing a gap", () => {
  const { blockedAreas } = createNavigation(
    { width: 5, height: 1 },
    ({ x }) => x === 2,
  );

  expect([...blockedAreas()]).toEqual([
    { x: 0, y: 0, width: 2, height: 1 },
    { x: 3, y: 0, width: 2, height: 1 },
  ]);
});
