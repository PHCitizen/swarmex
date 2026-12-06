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

/**
 * The avenue stops at the city border: it may run to the east edge of the world
 * so a wide camera view never shows a road cut short, but it never spills past
 * the map.
 */
export function newsRoadInView(view: Pick<Area, "x" | "width">): Area {
  const border = initialViewBounds.x + initialViewBounds.width;
  const wanted = Math.max(newsRoad.width, view.x + view.width - newsRoad.x);
  return {
    ...newsRoad,
    width: Math.max(newsRoad.width, Math.min(wanted, border - newsRoad.x)),
  };
}
