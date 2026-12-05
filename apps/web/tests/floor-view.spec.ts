import { expect, test } from "@playwright/test";
import {
  fitFloor,
  fittedFloorView,
  floorPointAt,
  panFloor,
  zoomFloor,
} from "../src/game/building/floor-view";

test("the entire world fits centered in wide and tall viewports", () => {
  expect(fitFloor({ width: 1000, height: 568 })).toEqual({
    x: 0,
    y: 96.5,
    width: 1000,
    height: 375,
    scale: 1.25,
  });
  expect(fitFloor({ width: 300, height: 600 })).toEqual({
    x: 0,
    y: 243.75,
    width: 300,
    height: 112.5,
    scale: 0.375,
  });
});

test("zoom keeps the point under the pointer fixed on a panned floor", () => {
  // The point at (0.5, 0.25) appears at (0.25, 0.5) after the pan.
  const panned = panFloor(fittedFloorView, { x: -0.25, y: 0.25 });
  const pointer = { x: 0.25, y: 0.5 };
  const zoomed = zoomFloor(panned, 2, pointer);
  expect(zoomed).toEqual({ x: -0.75, y: 0, zoom: 2 });
  expect(floorPointAt(panned, pointer)).toEqual({ x: 400, y: 75 });
  expect(floorPointAt(zoomed, pointer)).toEqual({ x: 400, y: 75 });
  expect(floorPointAt(zoomed, { x: 0, y: 0 })).toEqual({ x: 300, y: 0 });
});

test("panning cannot move the entire floor out of view", () => {
  expect(panFloor(zoomFloor(fittedFloorView, 2), { x: 10, y: -10 })).toEqual({
    x: 0.5,
    y: -1.5,
    zoom: 2,
  });
});

test("zoom is bounded between half size and three times the fitted size", () => {
  expect(zoomFloor(fittedFloorView, 0.01)).toEqual({
    x: 0.25,
    y: 0.25,
    zoom: 0.5,
  });
  expect(zoomFloor(fittedFloorView, 10)).toEqual({ x: -1, y: -1, zoom: 3 });
});
