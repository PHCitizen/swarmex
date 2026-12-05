import { expect, test } from "@playwright/test";
import {
  fitFloor,
  fittedFloorView,
  floorPointAt,
  panFloor,
  zoomFloor,
} from "../src/game/building/floor-view";

test("the campus overview fits centered in wide and tall viewports", () => {
  expect(fitFloor({ width: 2200, height: 1380 })).toEqual({
    x: 120,
    y: 0,
    width: 1960,
    height: 1380,
    scale: 2,
  });
  expect(fitFloor({ width: 490, height: 800 })).toEqual({
    x: 0,
    y: 227.5,
    width: 490,
    height: 345,
    scale: 0.5,
  });
});

test("zoom keeps the point under the pointer fixed on a panned floor", () => {
  // The point at (0.5, 0.25) appears at (0.25, 0.5) after the pan.
  const panned = panFloor(fittedFloorView, { x: -0.25, y: 0.25 });
  const pointer = { x: 0.25, y: 0.5 };
  const zoomed = zoomFloor(panned, 2, pointer);
  expect(zoomed).toEqual({ x: -0.75, y: 0, zoom: 2 });
  expect(floorPointAt(panned, pointer)).toEqual({ x: 310, y: -85.5 });
  expect(floorPointAt(zoomed, pointer)).toEqual({ x: 310, y: -85.5 });
  expect(floorPointAt(zoomed, { x: 0, y: 0 })).toEqual({ x: 187.5, y: -258 });
});

test("panning reaches overflow news plots but cannot move the center outside the full world", () => {
  const bottomLeft = floorPointAt(
    panFloor(zoomFloor(fittedFloorView, 2), { x: 10, y: -10 }),
    { x: 0.5, y: 0.5 },
  );
  expect(bottomLeft.x).toBeCloseTo(-190);
  expect(bottomLeft.y).toBeCloseTo(460);
  const topRight = floorPointAt(
    panFloor(zoomFloor(fittedFloorView, 2), { x: -10, y: 10 }),
    { x: 0.5, y: 0.5 },
  );
  expect(topRight.x).toBeCloseTo(800);
  expect(topRight.y).toBeCloseTo(-264);
});

test("zoom is bounded between half size and three times the fitted size", () => {
  expect(zoomFloor(fittedFloorView, 0.01)).toEqual({
    x: 0.25,
    y: 0.25,
    zoom: 0.5,
  });
  expect(zoomFloor(fittedFloorView, 10)).toEqual({ x: -1, y: -1, zoom: 3 });
});
