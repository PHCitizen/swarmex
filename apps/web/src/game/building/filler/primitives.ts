import type Phaser from "phaser";
import { fillerSpurWidth, type PlacedFillerArea } from "../filler-layout";
import { pixelLettering } from "../pixel-lettering";

export const fillerColors = {
  ink: 0x101d2a,
  steel: 0x52697b,
  lip: 0x95adb6,
  mint: 0x74ead8,
  amber: 0xffbf53,
  asphalt: 0x22323a,
  curb: 0x516a72,
  dash: 0xd9d3a6,
} as const;

export function drawFillerLabel(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  value: string,
  size: number,
  color = 0xd4e8eb,
) {
  graphics.fillStyle(color);
  for (const pixel of pixelLettering(value, size)) {
    graphics.fillRect(x + pixel.x, y + pixel.y, pixel.size, pixel.size);
  }
}

/**
 * Draws the shared plot pad, perimeter fence/wall, recessed deck plates,
 * road-facing gate apron, and title plaque for a filler area.
 */
export function drawFillerEnclosure(
  graphics: Phaser.GameObjects.Graphics,
  placed: PlacedFillerArea,
  deckColor = 0x243843,
  plaqueWidth = 64,
) {
  const { x, y, width, height } = placed.area;
  const { ink, steel, lip, mint, amber, asphalt, curb } = fillerColors;

  // Match the city's plot pad surround and drop shadow.
  graphics.fillStyle(0x263b41).fillRect(x - 5, y - 5, width + 10, height + 10);
  graphics.fillStyle(0x1c2d33).fillRect(x - 3, y - 3, width + 6, height + 6);
  graphics.fillStyle(0x0a1215, 0.35).fillRect(x + 3, y + 3, width, height);

  // Perimeter wall and recessed deck plates.
  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics.fillStyle(steel).fillRect(x + 1, y + 1, width - 2, height - 3);
  graphics.fillStyle(lip).fillRect(x + 2, y + 1, width - 4, 1);
  graphics.fillStyle(ink).fillRect(x + 4, y + 5, width - 8, height - 9);
  for (let j = 0; j < height - 9; j += 14) {
    for (let i = 0; i < width - 8; i += 23) {
      graphics
        .fillStyle(deckColor)
        .fillRect(
          x + 4 + i,
          y + 5 + j,
          Math.min(22, width - 8 - i),
          Math.min(13, height - 9 - j),
        );
      if (i + 3 < width - 8 && j + 3 < height - 9) {
        graphics.fillStyle(steel).fillRect(x + 6 + i, y + 7 + j, 1, 1);
      }
    }
  }

  // North loading/service gate aligned with the connecting road spur.
  const gateWidth = fillerSpurWidth - 2;
  const gateLeft = Math.round(placed.gateX - gateWidth / 2);
  const spurLeft = Math.round(placed.gateX - fillerSpurWidth / 2);
  graphics.fillStyle(curb).fillRect(spurLeft - 3, y - 5, 3, 5);
  graphics.fillStyle(curb).fillRect(spurLeft + fillerSpurWidth, y - 5, 3, 5);
  graphics.fillStyle(asphalt).fillRect(spurLeft, y - 5, fillerSpurWidth, 5);
  graphics.fillStyle(0x0d1a21).fillRect(gateLeft, y, gateWidth, 5);
  graphics.fillStyle(mint).fillRect(gateLeft + 2, y + 2, gateWidth - 4, 1);
  graphics.fillStyle(amber).fillRect(gateLeft - 2, y, 2, 4);
  graphics.fillRect(gateLeft + gateWidth, y, 2, 4);

  // Header plaque.
  graphics.fillStyle(ink).fillRect(x + 8, y + 9, plaqueWidth, 12);
  drawFillerLabel(graphics, x + 12, y + 12, placed.spec.label, 1, 0xd4e8eb);
}
