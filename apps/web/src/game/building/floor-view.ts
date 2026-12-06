import type { Area, Position } from "./building";
import { initialViewBounds, worldBounds } from "./world-layout";

// Offsets and anchors are fractions of the fitted canvas, independent of screen size.
export type FloorView = Readonly<Position & { zoom: number }>;
export const fittedFloorView: FloorView = { x: 0, y: 0, zoom: 1 };

export function fitFloor(viewport: Pick<Area, "width" | "height">) {
  const scale = Math.min(
    viewport.width / initialViewBounds.width,
    viewport.height / initialViewBounds.height,
  );
  const width = initialViewBounds.width * scale;
  const height = initialViewBounds.height * scale;
  return {
    scale,
    width,
    height,
    x: (viewport.width - width) / 2,
    y: (viewport.height - height) / 2,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Keeps the visible window inside the world. The city fills the fitted view, so
 * this leaves only the small padding ring: at fit you can nudge the frame a few
 * pixels, and zooming in opens the usual panning room.
 */
function bounded(view: FloorView): FloorView {
  const windowWidth = initialViewBounds.width / view.zoom;
  const windowHeight = initialViewBounds.height / view.zoom;
  return {
    zoom: view.zoom,
    x: clampCenter(
      view.x,
      windowWidth,
      worldBounds.x,
      worldBounds.width,
      initialViewBounds.x,
      initialViewBounds.width,
      view.zoom,
    ),
    y: clampCenter(
      view.y,
      windowHeight,
      worldBounds.y,
      worldBounds.height,
      initialViewBounds.y,
      initialViewBounds.height,
      view.zoom,
    ),
  };
}

function clampCenter(
  offset: number,
  windowSize: number,
  worldStart: number,
  worldSize: number,
  viewStart: number,
  viewSize: number,
  zoom: number,
): number {
  const half = Math.min(windowSize, worldSize) / 2;
  const minimum = worldStart + half;
  const maximum = worldStart + worldSize - half;
  if (minimum >= maximum) {
    // The window is wider than the world: center it and let it bleed evenly.
    return 0.5 - zoom * ((worldStart + worldSize / 2 - viewStart) / viewSize);
  }
  const center = viewStart + ((0.5 - offset) / zoom) * viewSize;
  const clamped = clamp(center, minimum, maximum);
  return 0.5 - zoom * ((clamped - viewStart) / viewSize);
}

// Convert a point within the fixed canvas (as fractions of its size) to floor units.
export function floorPointAt(view: FloorView, point: Position): Position {
  return {
    x:
      initialViewBounds.x +
      ((point.x - view.x) / view.zoom) * initialViewBounds.width,
    y:
      initialViewBounds.y +
      ((point.y - view.y) / view.zoom) * initialViewBounds.height,
  };
}

export function panFloor(view: FloorView, delta: Position): FloorView {
  return bounded({ ...view, x: view.x + delta.x, y: view.y + delta.y });
}

// Zooming out is capped just past the fitted view: the city stays framed with a
// thin padding ring instead of shrinking into a dot.
export const minFloorZoom = 0.9;
export const maxFloorZoom = 3;

export function zoomFloor(
  view: FloorView,
  factor: number,
  anchor: Position = { x: 0.5, y: 0.5 },
): FloorView {
  const zoom = clamp(view.zoom * factor, minFloorZoom, maxFloorZoom);
  const ratio = zoom / view.zoom;
  return bounded({
    zoom,
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
  });
}
