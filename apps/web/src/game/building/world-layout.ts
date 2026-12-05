import { avenue } from "../news/city-layout";
import { type Area, worldSize } from "./building";

export const swapStationVisible = true;

// Full navigation/panning extent, including the west GPU Farm and overflow news plots.
export const worldBounds = {
  x: -190,
  y: -264,
  width: worldSize.width + 190,
  height: worldSize.height + 264,
} as const satisfies Area;

// Fit the campus overview, including the Coin Park, west farms, and southern filler areas.
// Keep a small margin around the buildings; additional news plots stay pannable.
export const initialViewBounds = {
  x: -180,
  y: -258,
  width: 980,
  height: 690,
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
