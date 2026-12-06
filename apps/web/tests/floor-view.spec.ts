import { expect, test } from "@playwright/test";
import {
  fitFloor,
  fittedFloorView,
  floorPointAt,
  minFloorZoom,
  panFloor,
  zoomFloor,
} from "../src/game/building/floor-view";

test("the whole city fits centered in wide and tall viewports", () => {
  const wide = fitFloor({ width: 2200, height: 1380 });
  expect(wide.scale).toBeCloseTo(1.906, 3);
  expect(wide.width).toBeCloseTo(1887.02, 2);
  expect(wide.height).toBeCloseTo(1380, 2);
  expect(wide.x).toBeCloseTo(156.49, 2);
  expect(wide.y).toBe(0);

  const tall = fitFloor({ width: 490, height: 800 });
  expect(tall.scale).toBeCloseTo(0.495, 3);
  expect(tall.width).toBeCloseTo(490, 2);
  expect(tall.height).toBeCloseTo(358.34, 2);
  expect(tall.x).toBe(0);
  expect(tall.y).toBeCloseTo(220.83, 2);
});

test("zoom keeps the point under the pointer fixed on a panned floor", () => {
  // Panning is possible once the view is zoomed past the fit.
  const base = panFloor(zoomFloor(fittedFloorView, 2), { x: -0.2, y: 0.15 });
  const pointer = { x: 0.3, y: 0.7 };
  const zoomed = zoomFloor(base, 1.5, pointer);
  expect(zoomed.zoom).toBeCloseTo(3);
  const before = floorPointAt(base, pointer);
  const after = floorPointAt(zoomed, pointer);
  expect(after.x).toBeCloseTo(before.x, 5);
  expect(after.y).toBeCloseTo(before.y, 5);
});

test("panning reaches only the small padding ring around the fitted city", () => {
  // At twice the fitted zoom the visible window is half the city, so the
  // center may travel to the world edges but never past them.
  const bottomLeft = floorPointAt(
    panFloor(zoomFloor(fittedFloorView, 2), { x: 10, y: -10 }),
    { x: 0.5, y: 0.5 },
  );
  expect(bottomLeft.x).toBeCloseTo(47.5);
  expect(bottomLeft.y).toBeCloseTo(293);
  const topRight = floorPointAt(
    panFloor(zoomFloor(fittedFloorView, 2), { x: -10, y: 10 }),
    { x: 0.5, y: 0.5 },
  );
  expect(topRight.x).toBeCloseTo(562.5);
  expect(topRight.y).toBeCloseTo(-89);
});

test("zoom is bounded just past the fitted size and three times it", () => {
  const zoomedOut = zoomFloor(fittedFloorView, 0.01);
  expect(zoomedOut.zoom).toBeCloseTo(minFloorZoom);
  expect(zoomedOut.x).toBeCloseTo(0.05);
  expect(zoomedOut.y).toBeCloseTo(0.05);
  expect(zoomFloor(fittedFloorView, 10)).toEqual({ x: -1, y: -1, zoom: 3 });
});
