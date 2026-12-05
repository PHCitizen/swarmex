import type Phaser from "phaser";
import type { PlacedFillerArea } from "../filler-layout";
import { drawFillerEnclosure, fillerColors } from "./primitives";

const foliageDark = 0x40877b;
const foliageLight = 0x82b596;
const timberDark = 0x986447;
const timberLight = 0xd19867;
const paverDark = 0x304553;
const paverLight = 0x3f5766;
const waterDeep = 0x1e5c64;
const waterMid = 0x34888e;

/** Draws a hydroponic-style planter bed matching the main building's troughs. */
function drawPlanterBed(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const { ink, lip, mint } = fillerColors;
  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics.fillStyle(lip).fillRect(x + 1, y + height - 3, width - 2, 2);
  graphics.fillStyle(0x223836).fillRect(x + 2, y + 2, width - 4, height - 5);

  for (let px = x + 6; px <= x + width - 7; px += 9) {
    graphics
      .fillStyle(foliageDark)
      .fillTriangle(px, y + height - 4, px - 4, y + 2, px + 4, y + 5);
    graphics
      .fillStyle(foliageLight)
      .fillTriangle(
        px + 1,
        y + height - 4,
        px + 5,
        y + 1,
        px + 4,
        y + height - 5,
      );
    graphics.fillStyle(mint).fillRect(px + 2, y + 2, 1, 1);
  }
}

/** Draws a vertical park bench facing toward the central plaza. */
function drawOutdoorBench(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  facing: "east" | "west",
) {
  const { ink, steel, lip } = fillerColors;
  graphics.fillStyle(ink).fillRect(x, y, 12, 20);
  // Steel frame and end armrests.
  graphics.fillStyle(steel).fillRect(x + 1, y + 1, 10, 2);
  graphics.fillStyle(steel).fillRect(x + 1, y + 17, 10, 2);
  graphics.fillStyle(lip).fillRect(x + 2, y + 1, 8, 1);

  const seatX = facing === "east" ? x + 5 : x + 2;
  const backX = facing === "east" ? x + 2 : x + 8;
  // Wooden seat slats and backrest.
  graphics.fillStyle(timberDark).fillRect(seatX, y + 3, 5, 14);
  graphics.fillStyle(timberLight).fillRect(seatX + 1, y + 4, 3, 12);
  graphics.fillStyle(timberDark).fillRect(backX, y + 3, 2, 14);
  graphics.fillStyle(timberLight).fillRect(backX, y + 4, 1, 12);
  // Subtle slat dividers.
  for (let sy = y + 7; sy <= y + 13; sy += 4) {
    graphics.fillStyle(ink).fillRect(seatX, sy, 5, 1);
  }
}

/** Draws the central stone courtyard, water fountain, and bollard accents. */
function drawCentralPlaza(
  graphics: Phaser.GameObjects.Graphics,
  centerX: number,
  centerY: number,
) {
  const { ink, steel, lip, mint, amber } = fillerColors;
  const padW = 54;
  const padH = 48;
  const padX = centerX - padW / 2;
  const padY = centerY - padH / 2;

  graphics.fillStyle(ink).fillRect(padX, padY, padW, padH);
  graphics
    .fillStyle(paverDark)
    .fillRect(padX + 2, padY + 2, padW - 4, padH - 4);
  graphics
    .fillStyle(paverLight)
    .fillRect(padX + 5, padY + 5, padW - 10, padH - 10);
  graphics.fillStyle(lip).fillRect(padX + 2, padY + 2, padW - 4, 1);
  graphics.fillStyle(steel).fillRect(padX + 2, padY + padH - 3, padW - 4, 1);

  // Corner bollard lights framing the fountain courtyard.
  for (const bx of [padX + 4, padX + padW - 7]) {
    for (const by of [padY + 4, padY + padH - 7]) {
      graphics.fillStyle(ink).fillRect(bx, by, 3, 3);
      graphics.fillStyle(amber).fillRect(bx + 1, by + 1, 1, 1);
    }
  }

  // Tiered water fountain basin in the center of the courtyard.
  const basinW = 28;
  const basinH = 22;
  const basinX = centerX - basinW / 2;
  const basinY = centerY - basinH / 2;
  graphics.fillStyle(ink).fillRect(basinX, basinY, basinW, basinH);
  graphics
    .fillStyle(steel)
    .fillRect(basinX + 1, basinY + 1, basinW - 2, basinH - 2);
  graphics.fillStyle(lip).fillRect(basinX + 2, basinY + 1, basinW - 4, 1);
  graphics
    .fillStyle(waterDeep)
    .fillRect(basinX + 3, basinY + 3, basinW - 6, basinH - 6);
  graphics
    .fillStyle(waterMid)
    .fillRect(basinX + 5, basinY + 5, basinW - 10, basinH - 10);

  // Water ripples and central fountain spout.
  graphics.fillStyle(mint).fillRect(basinX + 6, centerY - 4, 4, 1);
  graphics.fillStyle(mint).fillRect(basinX + basinW - 10, centerY + 3, 4, 1);
  graphics.fillStyle(ink).fillRect(centerX - 3, centerY - 3, 6, 6);
  graphics.fillStyle(lip).fillRect(centerX - 2, centerY - 2, 4, 4);
  graphics.fillStyle(mint).fillRect(centerX - 1, centerY - 4, 2, 1);
  graphics.fillStyle(mint).fillRect(centerX - 4, centerY, 1, 1);
  graphics.fillStyle(mint).fillRect(centerX + 3, centerY, 1, 1);
  graphics.fillStyle(amber).fillRect(centerX - 1, centerY - 1, 2, 2);
}

/** Draws the Civic Break Plaza filler amenity. */
export function drawCivicPlaza(
  graphics: Phaser.GameObjects.Graphics,
  placed: PlacedFillerArea,
) {
  drawFillerEnclosure(graphics, placed, 0x243843, 54);

  const { x, y, width } = placed.area;
  const { ink, steel, lip, amber } = fillerColors;
  const centerX = x + Math.floor(width / 2);
  const centerY = y + 61;

  // Paved north entry walkway connecting the gate to the central courtyard.
  graphics.fillStyle(ink).fillRect(centerX - 9, y + 5, 18, 34);
  graphics.fillStyle(paverDark).fillRect(centerX - 7, y + 5, 14, 34);
  graphics.fillStyle(paverLight).fillRect(centerX - 5, y + 6, 10, 32);
  graphics.fillStyle(steel).fillRect(centerX - 7, y + 5, 1, 32);
  graphics.fillStyle(steel).fillRect(centerX + 6, y + 5, 1, 32);

  // Planter beds on the upper-right and lower borders.
  drawPlanterBed(graphics, x + 88, y + 10, 46, 14);
  drawPlanterBed(graphics, x + 10, y + 90, 46, 13);
  drawPlanterBed(graphics, x + 88, y + 90, 46, 13);

  // Side accent shrub box under the header plaque.
  drawPlanterBed(graphics, x + 10, y + 25, 36, 10);

  // Central stone courtyard and fountain.
  drawCentralPlaza(graphics, centerX, centerY);

  // Outdoor benches facing the fountain from west and east.
  drawOutdoorBench(graphics, x + 18, y + 40, "east");
  drawOutdoorBench(graphics, x + 18, y + 66, "east");
  drawOutdoorBench(graphics, x + 114, y + 40, "west");
  drawOutdoorBench(graphics, x + 114, y + 66, "west");

  // Warm break-plaza post lamps between each bench pair.
  for (const lampX of [x + 22, x + 118]) {
    graphics.fillStyle(ink).fillRect(lampX, y + 61, 4, 4);
    graphics.fillStyle(lip).fillRect(lampX + 1, y + 62, 2, 2);
    graphics.fillStyle(amber).fillRect(lampX + 1, y + 61, 2, 2);
  }
}
