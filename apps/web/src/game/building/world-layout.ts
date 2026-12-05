import { avenue } from "../news/city-layout";
import { type Area, worldSize } from "./building";

export const swapStationVisible = true;

// Full navigation/panning extent, including the west GPU Farm and overflow news plots.
export const worldBounds = {
  x: -190,
  y: 0,
  width: worldSize.width + 190,
  height: worldSize.height,
} as const satisfies Area;

// Match the primary composition: main floor, first two outlets, and swap
// station, with headroom above the building. Overflow plots remain pannable.
export const initialViewBounds = {
  x: 0,
  y: -24,
  width: 616,
  height: 308,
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
