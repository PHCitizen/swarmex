import type Phaser from "phaser";
import { pixelLettering } from "../building/pixel-lettering";
import { initialViewBounds, worldBounds } from "../building/world-layout";
import { type CityBlock, cityBlocks } from "./district-blocks";

// Backdrop massing in the same pixel idiom as the News District: a plot pad, a
// wall slab, a roof inset, a window grid, rooftop plant, and a short sign band.
const ink = 0x101d2a;
const padDark = 0x1c2d33;
const padMid = 0x263b41;
const highlight = 0xf4e6c9;
const signInk = 0x0d1a21;

const palettes = [
  { wall: 0x34495a, roof: 0x27394a, trim: 0x8fa9b8, glow: 0xffbf53 },
  { wall: 0x3d4a44, roof: 0x2c3630, trim: 0xb0ab8d, glow: 0xffd98a },
  { wall: 0x3b4256, roof: 0x2b3143, trim: 0xa0b6cc, glow: 0x8ed1ff },
  { wall: 0x42453a, roof: 0x32352c, trim: 0xc0b48f, glow: 0xffbf53 },
  { wall: 0x354a4b, roof: 0x263838, trim: 0x93c3bb, glow: 0x74ead8 },
  { wall: 0x453f4d, roof: 0x32303c, trim: 0xb6a8c4, glow: 0xa8adff },
] as const;

function drawRoofPlant(
  graphics: Phaser.GameObjects.Graphics,
  block: CityBlock,
  palette: (typeof palettes)[number],
) {
  const { x, y, width, height } = block.area;
  const style = block.seed % 4;
  const cx = x + Math.floor(width / 2);

  if (style === 0) {
    // Rooftop condenser bank.
    for (let index = 0; index < 3; index++) {
      graphics.fillStyle(ink).fillRect(x + 6 + index * 9, y + 5, 7, 4);
      graphics.fillStyle(0x55636b).fillRect(x + 7 + index * 9, y + 6, 5, 2);
    }
  } else if (style === 1) {
    // Water tank on legs.
    graphics.fillStyle(ink).fillRect(cx - 5, y + 4, 11, 7);
    graphics.fillStyle(0x6b5a45).fillRect(cx - 4, y + 5, 9, 5);
    graphics.fillStyle(palette.trim).fillRect(cx - 4, y + 5, 9, 1);
    graphics.fillStyle(ink).fillRect(cx - 4, y + 11, 1, 2);
    graphics.fillStyle(ink).fillRect(cx + 3, y + 11, 1, 2);
  } else if (style === 2) {
    // Stepped penthouse.
    graphics.fillStyle(ink).fillRect(cx - 10, y + 3, 21, 10);
    graphics.fillStyle(palette.roof).fillRect(cx - 9, y + 4, 19, 8);
    graphics.fillStyle(palette.glow, 0.5).fillRect(cx - 7, y + 6, 6, 2);
    graphics.fillRect(cx + 2, y + 6, 6, 2);
  } else {
    // Satellite dish and mast.
    graphics.fillStyle(ink).fillRect(cx + 6, y + 3, 1, 7);
    graphics.fillStyle(palette.trim).fillCircle(cx + 8, y + 4, 3);
    graphics.fillStyle(ink).fillCircle(cx + 8, y + 4, 1);
    graphics.fillStyle(ink).fillRect(cx - 14, y + 5, 8, 5);
    graphics.fillStyle(palette.trim).fillRect(cx - 13, y + 6, 6, 1);
  }
  // Rooftop guard rail along the front edge.
  graphics.fillStyle(ink, 0.8).fillRect(x + 2, y + height - 4, width - 4, 1);
}

function drawBlock(graphics: Phaser.GameObjects.Graphics, block: CityBlock) {
  const { x, y, width, height } = block.area;
  const palette = palettes[block.seed % palettes.length];

  // Plot pad, matching the news outlet pads so the two layers sit together.
  graphics.fillStyle(padMid).fillRect(x - 4, y - 4, width + 8, height + 8);
  graphics.fillStyle(padDark).fillRect(x - 2, y - 2, width + 4, height + 4);
  graphics.fillStyle(0x0a1215, 0.32).fillRect(x + 2, y + 2, width, height);

  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics
    .fillStyle(palette.wall)
    .fillRect(x + 1, y + 1, width - 2, height - 2);
  graphics
    .fillStyle(palette.roof)
    .fillRect(x + 3, y + 3, width - 6, height - 8);
  graphics.fillStyle(palette.trim).fillRect(x + 3, y + 3, width - 6, 1);
  graphics.fillStyle(ink, 0.7).fillRect(x + 3, y + height - 5, width - 6, 1);

  drawRoofPlant(graphics, block, palette);

  // Window grid on the street-facing slab with a few lit rooms.
  const windowRows = Math.max(1, Math.floor((height - 16) / 9));
  for (let row = 0; row < windowRows; row++) {
    const wy = y + height - 10 - row * 9;
    if (wy < y + 14) break;
    for (let wx = x + 5; wx < x + width - 7; wx += 8) {
      const lit = (block.seed + row * 5 + Math.floor(wx / 8)) % 4 === 0;
      graphics.fillStyle(lit ? palette.glow : 0x172530);
      graphics.fillRect(wx, wy, 4, 3);
    }
  }

  // Sign band with a short ledger-style label. Long names wrap onto a second
  // line written straight onto the wall, so nothing is ever clipped.
  if (height >= 24 && width >= 28) {
    const maxWidth = width - 8;
    const lines: string[] = [];
    let current = "";
    for (const word of block.label.split(" ")) {
      const next = current ? `${current} ${word}` : word;
      if (next.length * 4 - 1 <= maxWidth) {
        current = next;
        continue;
      }
      if (current) lines.push(current);
      current = word;
    }
    if (current) lines.push(current);

    if (lines.length === 1) {
      const text = lines[0];
      const bandWidth = text.length * 4 + 7;
      const bandX = x + Math.floor((width - bandWidth) / 2);
      const bandY = y + height - 15;
      graphics.fillStyle(signInk).fillRect(bandX, bandY, bandWidth, 11);
      graphics.fillStyle(palette.glow).fillRect(bandX, bandY, bandWidth, 1);
      for (const pixel of pixelLettering(text, 1)) {
        graphics.fillRect(
          bandX + 3 + pixel.x,
          bandY + 4 + pixel.y,
          pixel.size,
          pixel.size,
        );
      }
      graphics.fillStyle(highlight, 0.65).fillRect(bandX + 2, bandY + 8, 2, 1);
    } else {
      const top = y + height - 15 - (lines.length - 1) * 7;
      for (const [index, line] of lines.entries()) {
        const textWidth = line.length * 4 - 1;
        const lineX = x + Math.floor((width - textWidth) / 2);
        const lineY = top + index * 7;
        graphics
          .fillStyle(signInk, 0.55)
          .fillRect(lineX - 2, lineY - 1, textWidth + 4, 7);
        graphics.fillStyle(index === 0 ? palette.glow : highlight);
        for (const pixel of pixelLettering(line, 1)) {
          graphics.fillRect(
            lineX + pixel.x,
            lineY + pixel.y,
            pixel.size,
            pixel.size,
          );
        }
      }
    }
  }
}

/**
 * Paints the padding ring around the fitted view. At full zoom-out the frame is
 * a ring of rooftops around the city instead of bare canvas, so the map reads
 * as one built-up place edge to edge.
 */
function drawEdgeCarpet(graphics: Phaser.GameObjects.Graphics) {
  const right = initialViewBounds.x + initialViewBounds.width;
  const bottom = initialViewBounds.y + initialViewBounds.height;
  const strips = [
    {
      x: worldBounds.x,
      y: worldBounds.y,
      width: worldBounds.width,
      height: initialViewBounds.y - worldBounds.y,
      horizontal: true,
    },
    {
      x: worldBounds.x,
      y: bottom,
      width: worldBounds.width,
      height: worldBounds.y + worldBounds.height - bottom,
      horizontal: true,
    },
    {
      x: worldBounds.x,
      y: initialViewBounds.y,
      width: initialViewBounds.x - worldBounds.x,
      height: initialViewBounds.height,
      horizontal: false,
    },
    {
      x: right,
      y: initialViewBounds.y,
      width: worldBounds.x + worldBounds.width - right,
      height: initialViewBounds.height,
      horizontal: false,
    },
  ];
  for (const strip of strips) {
    if (strip.width <= 0 || strip.height <= 0) continue;
    graphics.fillStyle(ink).fillRect(strip.x, strip.y, strip.width, strip.height);
    graphics
      .fillStyle(0x1d2b33)
      .fillRect(strip.x, strip.y, strip.width - 1, strip.height - 1);
    const span = strip.horizontal ? strip.width : strip.height;
    let tile = 0;
    for (let offset = 2; offset < span - 4; offset += 9) {
      const palette = palettes[tile % palettes.length];
      tile++;
      const tileX = strip.horizontal ? strip.x + offset : strip.x + 1;
      const tileY = strip.horizontal ? strip.y + 1 : strip.y + offset;
      const tileWidth = strip.horizontal ? 6 : strip.width - 2;
      const tileHeight = strip.horizontal ? strip.height - 2 : 6;
      graphics
        .fillStyle(palette.wall)
        .fillRect(tileX, tileY, tileWidth, tileHeight);
      graphics
        .fillStyle(palette.roof)
        .fillRect(tileX, tileY, tileWidth, 1);
      if (tile % 2 === 0) {
        graphics.fillStyle(palette.glow).fillRect(tileX + 2, tileY + 2, 2, 1);
      }
    }
  }
}

/**
 * Paints the backdrop city massing. Drawn before the dynamic news layer, so a
 * real outlet always wins the plot it is assigned.
 */
export function drawCityDistricts(scene: Phaser.Scene) {
  const ground = scene.add.graphics().setDepth(0);
  const details = scene.add.graphics().setDepth(1);
  drawEdgeCarpet(ground);
  for (const block of cityBlocks) {
    // Street strip in front of each block ties it to the lane it faces.
    ground
      .fillStyle(0x2a3b44, 0.55)
      .fillRect(
        block.area.x - 6,
        block.area.y + block.area.height + 4,
        block.area.width + 12,
        4,
      );
    drawBlock(details, block);
  }
}
