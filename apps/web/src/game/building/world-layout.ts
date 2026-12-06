import { avenue } from "../news/city-layout";
import { type Area, worldSize } from "./building";

export const swapStationVisible = true;

// The fitted view is the whole city plus a hairline margin, so a laptop screen
// holds every district at once without panning.
export const initialViewBounds = {
  x: -190,
  y: -260,
  width: worldSize.width + 190,
  height: worldSize.height + 264,
} as const satisfies Area;

// Panning and zooming out may only reveal a small padding ring around that
// view; the city is the map, not a crop of it.
export const worldPadding = 10;

export const worldBounds = {
  x: initialViewBounds.x - worldPadding,
  y: initialViewBounds.y - worldPadding,
  width: initialViewBounds.width + worldPadding * 2,
  height: initialViewBounds.height + worldPadding * 2,
} as const satisfies Area;

export const newsRoad = avenue;

/** Extend beyond the camera's east edge; keep arrow positions world-anchored. */
export function newsRoadInView(view: Pick<Area, "x" | "width">): Area {
  const repeat = 124;
  const visibleWidth = Math.max(
    newsRoad.width,
    view.x + view.width - newsRoad.x,
  );
  return {
    ...newsRoad,
    width: (Math.ceil(visibleWidth / repeat) + 1) * repeat,
  };
}
