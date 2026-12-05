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

function bounded(view: FloorView): FloorView {
  // Fit the primary composition, but allow panning across the full world.
  return {
    zoom: view.zoom,
    x: clamp(
      view.x,
      0.5 -
        (view.zoom *
          (worldBounds.x + worldBounds.width - initialViewBounds.x)) /
          initialViewBounds.width,
      0.5 -
        (view.zoom * (worldBounds.x - initialViewBounds.x)) /
          initialViewBounds.width,
    ),
    y: clamp(
      view.y,
      0.5 -
        (view.zoom *
          (worldBounds.y + worldBounds.height - initialViewBounds.y)) /
          initialViewBounds.height,
      0.5 -
        (view.zoom * (worldBounds.y - initialViewBounds.y)) /
          initialViewBounds.height,
    ),
  };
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

export function zoomFloor(
  view: FloorView,
  factor: number,
  anchor: Position = { x: 0.5, y: 0.5 },
): FloorView {
  const zoom = clamp(view.zoom * factor, 0.5, 3);
  const ratio = zoom / view.zoom;
  return bounded({
    zoom,
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
  });
}
