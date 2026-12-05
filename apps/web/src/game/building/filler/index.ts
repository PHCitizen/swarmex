import type Phaser from "phaser";
import {
  type FillerKind,
  type FillerRoadSegment,
  fillerRoadCurb,
  type PlacedFillerArea,
} from "../filler-layout";
import { drawCivicPlaza } from "./civic-plaza";
import { drawCourierLot } from "./courier-lot";
import { fillerColors } from "./primitives";

type FillerDrawer = (
  graphics: Phaser.GameObjects.Graphics,
  area: PlacedFillerArea,
) => void;

const fillerDrawers: Record<FillerKind, FillerDrawer> = {
  "civic-plaza": drawCivicPlaza,
  "courier-lot": drawCourierLot,
};

/** Draws placed temporary/filler city amenities above the road layer. */
export function drawFillerAreas(
  scene: Phaser.Scene,
  areas: readonly PlacedFillerArea[],
) {
  const graphics = scene.add.graphics().setDepth(1);
  for (const area of areas) {
    fillerDrawers[area.spec.kind](graphics, area);
  }
}

/** Draws connecting roads linking filler areas to the primary road network. */
export function drawFillerRoads(
  scene: Phaser.Scene,
  roads: readonly FillerRoadSegment[],
) {
  const graphics = scene.add.graphics().setDepth(0);
  const { asphalt, curb, dash } = fillerColors;

  // Draw horizontal lanes first so south-spur junctions open bottom curbs cleanly.
  const orderedRoads = [
    ...roads.filter((segment) => segment.orientation === "horizontal"),
    ...roads.filter((segment) => segment.orientation === "vertical"),
  ];

  for (const segment of orderedRoads) {
    const { x, y, width, height } = segment.area;
    if (segment.orientation === "horizontal") {
      const isWestDriveway = segment.junction === "west-driveway";
      const isEastDriveway = segment.junction === "east-driveway";
      const curbX = isWestDriveway ? x : x - fillerRoadCurb;
      const endCapX = isWestDriveway ? x + width : x - fillerRoadCurb;

      graphics
        .fillStyle(curb)
        .fillRect(
          curbX,
          y - fillerRoadCurb,
          width + fillerRoadCurb,
          fillerRoadCurb,
        );
      graphics
        .fillStyle(curb)
        .fillRect(curbX, y + height, width + fillerRoadCurb, fillerRoadCurb);
      graphics.fillStyle(curb).fillRect(endCapX, y, fillerRoadCurb, height);

      const junctionX = isWestDriveway ? x - fillerRoadCurb : x;
      const junctionWidth =
        isEastDriveway || isWestDriveway ? width + fillerRoadCurb : width;
      graphics.fillStyle(asphalt).fillRect(junctionX, y, junctionWidth, height);

      graphics.fillStyle(dash, 0.55);
      const centerY = y + Math.floor(height / 2);
      for (let dx = x + 10; dx < x + width - 6; dx += 18) {
        graphics.fillRect(dx, centerY, 8, 1);
      }
    } else {
      graphics
        .fillStyle(curb)
        .fillRect(x - fillerRoadCurb, y, fillerRoadCurb, height);
      graphics.fillStyle(curb).fillRect(x + width, y, fillerRoadCurb, height);

      const junctionY =
        segment.junction === "south-spur" ? y - fillerRoadCurb : y;
      const junctionHeight =
        segment.junction === "south-spur" ? height + fillerRoadCurb : height;
      graphics.fillStyle(asphalt).fillRect(x, junctionY, width, junctionHeight);

      graphics.fillStyle(dash, 0.55);
      const centerX = x + Math.floor(width / 2);
      for (let dy = y + 2; dy < y + height - 3; dy += 8) {
        graphics.fillRect(centerX, dy, 1, 4);
      }
    }
  }
}
