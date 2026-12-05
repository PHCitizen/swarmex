import type Phaser from "phaser";
import type { PlacedFillerArea } from "../filler-layout";
import { drawFillerEnclosure, fillerColors } from "./primitives";

/** Draws the Utility / Solar Yard filler amenity. */
export function drawUtilityYard(
  graphics: Phaser.GameObjects.Graphics,
  placed: PlacedFillerArea,
) {
  drawFillerEnclosure(graphics, placed);

  const { x, y } = placed.area;
  const { ink, steel, lip, mint, amber } = fillerColors;

  // 2x2 Solar panel arrays on the west side of the yard.
  for (const rowY of [y + 27, y + 66]) {
    for (const colX of [x + 10, x + 48]) {
      graphics.fillStyle(ink).fillRect(colX, rowY, 32, 31);
      graphics.fillStyle(steel).fillRect(colX + 1, rowY + 1, 30, 29);
      graphics.fillStyle(0x1b3a54).fillRect(colX + 3, rowY + 3, 26, 25);
      for (let gx = colX + 9; gx < colX + 28; gx += 6) {
        graphics.fillStyle(0x3a7090).fillRect(gx, rowY + 3, 1, 25);
      }
      for (let gy = rowY + 9; gy < rowY + 28; gy += 6) {
        graphics.fillStyle(0x3a7090).fillRect(colX + 3, gy, 26, 1);
      }
      graphics.fillStyle(mint).fillRect(colX + 4, rowY + 2, 24, 1);
    }
  }

  // Backup generator / inverter housing and cooling vents on the east side.
  const genX = x + 90;
  const genY = y + 24;
  graphics.fillStyle(ink).fillRect(genX + 2, genY + 3, 44, 72);
  graphics.fillStyle(steel).fillRect(genX, genY, 44, 72);
  graphics.fillStyle(0x2a3f4a).fillRect(genX + 2, genY + 2, 40, 68);
  graphics.fillStyle(lip).fillRect(genX + 2, genY + 2, 40, 1);

  for (const ventY of [genY + 10, genY + 26]) {
    graphics.fillStyle(ink).fillRect(genX + 6, ventY, 32, 10);
    for (let i = 0; i < 30; i += 3) {
      graphics.fillStyle(steel).fillRect(genX + 7 + i, ventY + 2, 1, 6);
    }
  }

  graphics.fillStyle(ink).fillRect(genX + 6, genY + 42, 32, 20);
  graphics.fillStyle(0x172834).fillRect(genX + 7, genY + 43, 30, 18);
  graphics.fillStyle(mint).fillRect(genX + 10, genY + 47, 8, 3);
  graphics.fillStyle(amber).fillRect(genX + 21, genY + 47, 8, 3);
  graphics.fillStyle(mint).fillRect(genX + 10, genY + 54, 20, 2);
}
