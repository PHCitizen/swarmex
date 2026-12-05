import type Phaser from "phaser";
import { type Area, buildingBounds } from "./building";
import {
  fitGpuFarmSign,
  gpuFarmBounds,
  gpuFarmName,
  solarFarmBounds,
} from "./gpu-farm";
import { pixelLettering } from "./pixel-lettering";

const ink = 0x101d2a;
const steel = 0x52697b;
const lip = 0x95adb6;
const mint = 0x74ead8;
const amber = 0xffbf53;
const plaqueBg = 0x0d1a21;
const deckPlate = 0x243843;
const shroudBody = 0x2f4554;
const pcbDark = 0x182630;
const bladeDark = 0x5f7987;
const bladeLight = 0x8da6b2;

const signPlaque = {
  x: gpuFarmBounds.x + 7,
  y: gpuFarmBounds.y + 9,
  width: gpuFarmBounds.width - 14,
  height: 16,
  innerWidth: gpuFarmBounds.width - 22,
} as const;

const gpuSize = { width: 58, height: 68 } as const;
const gpuSlots = [gpuFarmBounds.y + 32, gpuFarmBounds.y + 110].flatMap(
  (gy, row) =>
    [
      gpuFarmBounds.x + 12,
      gpuFarmBounds.x + gpuFarmBounds.width - 12 - gpuSize.width,
    ].map((gx, col) => ({
      index: row * 2 + col,
      x: gx,
      y: gy,
      fanCenterX: gx + 25,
      fanCentersY: [gy + 21, gy + 47] as const,
    })),
);

const conduitCorridorsY = [
  gpuFarmBounds.y + 50,
  gpuFarmBounds.y + 122,
] as const;

const solarConduitsX = [
  solarFarmBounds.x + 34,
  solarFarmBounds.x + 104,
] as const;

function drawCampusBay(art: Phaser.GameObjects.Graphics, bounds: Area) {
  const { x, y, width, height } = bounds;
  // Layered plot pad surround and drop shadow matching the main campus.
  art.fillStyle(0x263b41).fillRect(x - 5, y - 5, width + 10, height + 10);
  art.fillStyle(0x1c2d33).fillRect(x - 3, y - 3, width + 6, height + 6);
  art.fillStyle(0x0a1215, 0.35).fillRect(x + 3, y + 3, width, height);

  // Steel perimeter wall and mint trim.
  art.fillStyle(ink).fillRect(x, y, width, height);
  art.fillStyle(steel).fillRect(x + 1, y + 1, width - 2, height - 3);
  art.fillStyle(lip).fillRect(x + 2, y + 1, width - 4, 1);
  art.fillStyle(mint).fillRect(x + 8, y + 3, 17, 1);
  art.fillStyle(mint).fillRect(x + width - 25, y + 3, 13, 1);

  drawDeckPlates(art, x + 4, y + 6, width - 8, height - 10);
}

function drawDeckPlates(
  art: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  art.fillStyle(ink).fillRect(x, y, width, height);
  for (let j = 0; j < height; j += 14) {
    for (let i = 0; i < width; i += 23) {
      art
        .fillStyle(deckPlate)
        .fillRect(
          x + i,
          y + j,
          Math.min(22, width - i),
          Math.min(13, height - j),
        );
      if (i + 3 < width && j + 3 < height) {
        art.fillStyle(steel).fillRect(x + i + 2, y + j + 2, 1, 1);
      }
    }
  }
}

function drawVent(
  art: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
) {
  art.fillStyle(ink).fillRect(x, y, width, 7);
  art.fillStyle(lip).fillRect(x + 1, y, width - 2, 1);
  for (let i = 3; i < width - 2; i += 3) {
    art.fillStyle(steel).fillRect(x + i, y + 2, 1, 4);
  }
}

function drawPowerConduits(art: Phaser.GameObjects.Graphics) {
  const startX = gpuFarmBounds.x + gpuFarmBounds.width - 1;
  const endX = buildingBounds.x + 1;
  const span = endX - startX;

  for (const cy of conduitCorridorsY) {
    // Ground cable trench and protective framing.
    art.fillStyle(ink).fillRect(startX, cy, span, 18);
    art.fillStyle(0x1c2d33).fillRect(startX, cy + 2, span, 14);

    // Paired heavy power/data pipes bridging into the main building's west wall.
    for (const offsetY of [4, 10]) {
      art.fillStyle(ink).fillRect(startX, cy + offsetY, span, 4);
      art.fillStyle(steel).fillRect(startX, cy + offsetY + 1, span, 2);
      art.fillStyle(lip).fillRect(startX, cy + offsetY + 1, span, 1);
    }

    // Conduit clamp collars along the span.
    for (const collarX of [startX + 9, startX + 19]) {
      art.fillStyle(ink).fillRect(collarX, cy + 2, 4, 14);
      art.fillStyle(steel).fillRect(collarX + 1, cy + 3, 2, 12);
    }

    // Wall junction collars on the GPU Farm east wall and main building west wall.
    art.fillStyle(ink).fillRect(startX - 1, cy + 1, 4, 16);
    art.fillStyle(steel).fillRect(startX, cy + 2, 2, 14);
    art.fillStyle(ink).fillRect(endX - 3, cy + 1, 4, 16);
    art.fillStyle(steel).fillRect(endX - 2, cy + 2, 2, 14);
    art.fillStyle(mint).fillRect(endX - 2, cy + 5, 1, 2);
    art.fillStyle(amber).fillRect(endX - 2, cy + 11, 1, 2);
  }
}

function drawVerticalPowerConduits(art: Phaser.GameObjects.Graphics) {
  const startY = gpuFarmBounds.y + gpuFarmBounds.height - 1;
  const endY = solarFarmBounds.y + 1;
  const span = endY - startY;

  for (const cx of solarConduitsX) {
    art.fillStyle(ink).fillRect(cx, startY, 18, span);
    art.fillStyle(0x1c2d33).fillRect(cx + 2, startY, 14, span);

    // Paired heavy DC power lines feeding the GPU Farm from the Solar Farm.
    for (const offsetX of [4, 10]) {
      art.fillStyle(ink).fillRect(cx + offsetX, startY, 4, span);
      art.fillStyle(steel).fillRect(cx + offsetX + 1, startY, 2, span);
      art.fillStyle(lip).fillRect(cx + offsetX + 1, startY, 1, span);
    }

    for (const collarY of [startY + 9, startY + 19]) {
      art.fillStyle(ink).fillRect(cx + 2, collarY, 14, 4);
      art.fillStyle(steel).fillRect(cx + 3, collarY + 1, 12, 2);
    }

    art.fillStyle(ink).fillRect(cx + 1, startY - 1, 16, 4);
    art.fillStyle(steel).fillRect(cx + 2, startY, 14, 2);
    art.fillStyle(ink).fillRect(cx + 1, endY - 3, 16, 4);
    art.fillStyle(steel).fillRect(cx + 2, endY - 2, 14, 2);
    art.fillStyle(mint).fillRect(cx + 5, startY, 2, 1);
    art.fillStyle(amber).fillRect(cx + 11, startY, 2, 1);
  }
}

function drawGpuModuleChassis(
  art: Phaser.GameObjects.Graphics,
  slot: (typeof gpuSlots)[number],
) {
  const { x: gx, y: gy, fanCenterX, fanCentersY } = slot;
  const { width, height } = gpuSize;

  // Drop shadow and dark PCB substrate.
  art.fillStyle(0x0a1215, 0.45).fillRect(gx + 2, gy + 2, width, height);
  art.fillStyle(ink).fillRect(gx, gy, width, height);
  art.fillStyle(pcbDark).fillRect(gx + 1, gy + 1, width - 2, height - 2);

  // Cooler shroud on the left 46px; power/VRM header on the right 8px.
  art.fillStyle(steel).fillRect(gx + 2, gy + 3, 46, height - 6);
  art.fillStyle(shroudBody).fillRect(gx + 3, gy + 4, 44, height - 8);
  art.fillStyle(lip).fillRect(gx + 3, gy + 3, 44, 1);

  // Exposed aluminum heatsink fin arrays at the top and bottom exhaust edges.
  for (const finY of [gy + 5, gy + height - 9]) {
    art.fillStyle(ink).fillRect(gx + 10, finY, 34, 4);
    for (let fx = gx + 12; fx < gx + 43; fx += 3) {
      art.fillStyle(lip).fillRect(fx, finY + 1, 1, 2);
    }
  }

  // Power/VRM header block with 8-pin socket and gold capacitors.
  art.fillStyle(ink).fillRect(gx + 49, gy + 6, 7, height - 12);
  art.fillStyle(0x233542).fillRect(gx + 50, gy + 7, 5, height - 14);
  art.fillStyle(amber).fillRect(gx + 51, gy + 14, 3, 8);
  art.fillStyle(steel).fillRect(gx + 51, gy + 28, 3, 5);
  art.fillStyle(steel).fillRect(gx + 51, gy + 37, 3, 5);
  art.fillStyle(mint).fillRect(gx + 51, gy + 48, 3, 6);

  // Gold-finger edge connector along the bottom edge.
  art.fillStyle(ink).fillRect(gx + 9, gy + height - 2, 28, 3);
  for (let px = gx + 11; px < gx + 35; px += 3) {
    art.fillStyle(amber).fillRect(px, gy + height - 1, 2, 2);
  }

  // Two recessed circular fan wells.
  for (const fcy of fanCentersY) {
    art.fillStyle(steel).fillCircle(fanCenterX, fcy, 11);
    art.fillStyle(plaqueBg).fillCircle(fanCenterX, fcy, 10);
  }
}

/**
 * Draws the static GPU Farm exterior, recessed deck, conduit bridge to the main
 * building, sign plaque frame, and 2x2 GPU card chassis at depth 1.
 */
export function drawGpuFarmStatic(scene: Phaser.Scene) {
  const art = scene.add.graphics().setDepth(1);

  drawPowerConduits(art);

  const { x, y, width, height } = gpuFarmBounds;
  drawCampusBay(art, gpuFarmBounds);

  // Central power/coolant spine linking all 4 GPU modules to the east conduits.
  const spineX = x + Math.floor(width / 2);
  art.fillStyle(ink).fillRect(spineX - 4, y + 28, 8, height - 42);
  art.fillStyle(0x1d313b).fillRect(spineX - 2, y + 29, 4, height - 44);
  art.fillStyle(mint, 0.7).fillRect(spineX - 1, y + 31, 2, height - 48);

  for (const cy of conduitCorridorsY) {
    art.fillStyle(ink).fillRect(spineX - 2, cy + 5, x + width - spineX, 8);
    art.fillStyle(0x1d313b).fillRect(spineX - 1, cy + 6, x + width - spineX, 6);
    art.fillStyle(mint, 0.7).fillRect(spineX, cy + 8, x + width - spineX, 2);
  }

  // Sign plaque frame above the GPU bay.
  art
    .fillStyle(ink)
    .fillRect(signPlaque.x, signPlaque.y, signPlaque.width, signPlaque.height);
  art
    .fillStyle(plaqueBg)
    .fillRect(
      signPlaque.x + 1,
      signPlaque.y + 1,
      signPlaque.width - 2,
      signPlaque.height - 2,
    );
  art
    .fillStyle(mint)
    .fillRect(signPlaque.x + 2, signPlaque.y + 1, signPlaque.width - 4, 1);
  art
    .fillStyle(steel)
    .fillRect(
      signPlaque.x + 2,
      signPlaque.y + signPlaque.height - 2,
      signPlaque.width - 4,
      1,
    );

  for (const slot of gpuSlots) {
    drawGpuModuleChassis(art, slot);
  }

  drawVent(art, x + 16, y + height - 13, 34);
  drawVent(art, x + width - 50, y + height - 13, 34);
}

/**
 * Draws the Solar Farm primary power facility directly south of the GPU Farm,
 * connected to it via heavy DC power conduits at depth 1.
 */
export function drawSolarFarmStatic(scene: Phaser.Scene) {
  const art = scene.add.graphics().setDepth(1);

  drawVerticalPowerConduits(art);
  drawCampusBay(art, solarFarmBounds);

  const { x, y } = solarFarmBounds;

  // Header plaque.
  art.fillStyle(ink).fillRect(x + 8, y + 8, 60, 12);
  art.fillStyle(0xd4e8eb);
  for (const pixel of pixelLettering("SOLAR FARM", 1)) {
    art.fillRect(x + 12 + pixel.x, y + 11 + pixel.y, pixel.size, pixel.size);
  }

  // 2x2 Solar panel arrays on the west side.
  for (const rowY of [y + 25, y + 64]) {
    for (const colX of [x + 12, x + 52]) {
      art.fillStyle(ink).fillRect(colX, rowY, 34, 32);
      art.fillStyle(steel).fillRect(colX + 1, rowY + 1, 32, 30);
      art.fillStyle(0x1b3a54).fillRect(colX + 3, rowY + 3, 28, 26);
      for (let gx = colX + 9; gx < colX + 30; gx += 6) {
        art.fillStyle(0x3a7090).fillRect(gx, rowY + 3, 1, 26);
      }
      for (let gy = rowY + 9; gy < rowY + 29; gy += 6) {
        art.fillStyle(0x3a7090).fillRect(colX + 3, gy, 28, 1);
      }
      art.fillStyle(mint).fillRect(colX + 4, rowY + 2, 26, 1);
    }
  }

  // Power inverter / DC bus cabinet on the east side feeding the north conduits.
  const genX = x + 98;
  const genY = y + 20;
  art.fillStyle(ink).fillRect(genX + 2, genY + 3, 46, 76);
  art.fillStyle(steel).fillRect(genX, genY, 46, 76);
  art.fillStyle(0x2a3f4a).fillRect(genX + 2, genY + 2, 42, 72);
  art.fillStyle(lip).fillRect(genX + 2, genY + 2, 42, 1);

  for (const ventY of [genY + 10, genY + 26]) {
    art.fillStyle(ink).fillRect(genX + 6, ventY, 34, 10);
    for (let i = 0; i < 32; i += 3) {
      art.fillStyle(steel).fillRect(genX + 7 + i, ventY + 2, 1, 6);
    }
  }

  art.fillStyle(ink).fillRect(genX + 6, genY + 44, 34, 22);
  art.fillStyle(0x172834).fillRect(genX + 7, genY + 45, 32, 20);
  art.fillStyle(mint).fillRect(genX + 10, genY + 49, 10, 3);
  art.fillStyle(amber).fillRect(genX + 23, genY + 49, 10, 3);
  art.fillStyle(mint).fillRect(genX + 10, genY + 56, 23, 2);

  // Power bus trace leading from inverter up to the east conduit junction.
  art.fillStyle(mint, 0.7).fillRect(x + 112, y + 6, 2, 14);
}

function drawSpinningFan(
  graphics: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  angle: number,
) {
  const bladeCount = 4;
  const outerRadius = 8.5;
  const leadRadius = 8.5;

  for (let i = 0; i < bladeCount; i++) {
    const a = angle + (i * Math.PI * 2) / bladeCount;
    const x1 = cx + Math.cos(a) * outerRadius;
    const y1 = cy + Math.sin(a) * outerRadius;
    const x2 = cx + Math.cos(a + 0.58) * outerRadius;
    const y2 = cy + Math.sin(a + 0.58) * outerRadius;
    const xl = cx + Math.cos(a + 0.16) * leadRadius;
    const yl = cy + Math.sin(a + 0.16) * leadRadius;

    graphics.fillStyle(bladeDark).fillTriangle(cx, cy, x1, y1, x2, y2);
    graphics.fillStyle(bladeLight).fillTriangle(cx, cy, x1, y1, xl, yl);
  }

  graphics.fillStyle(ink).fillCircle(cx, cy, 3);
  graphics.fillStyle(lip).fillCircle(cx, cy, 2);
  graphics.fillStyle(mint).fillRect(cx - 1, cy - 1, 1, 1);
}

/**
 * Draws the live GPU Farm host sign and animated spinning GPU cooling fans.
 */
export function drawGpuFarmDynamic(
  graphics: Phaser.GameObjects.Graphics,
  elapsedMs: number,
  baseUrl: string,
) {
  const sign = fitGpuFarmSign(gpuFarmName(baseUrl), signPlaque.innerWidth);
  const textX = signPlaque.x + Math.round((signPlaque.width - sign.width) / 2);
  const textY =
    signPlaque.y + Math.round((signPlaque.height - 5 * sign.size) / 2);

  graphics.fillStyle(0xd4e8eb);
  for (const pixel of pixelLettering(sign.text, sign.size)) {
    graphics.fillRect(textX + pixel.x, textY + pixel.y, pixel.size, pixel.size);
  }

  for (const slot of gpuSlots) {
    const direction = slot.index % 2 === 0 ? 1 : -1;
    slot.fanCentersY.forEach((fcy, fanIndex) => {
      const angle =
        direction * (elapsedMs / 150) + slot.index * 0.9 + fanIndex * 0.7;
      drawSpinningFan(graphics, slot.fanCenterX, fcy, angle);
    });

    // Staggered compute activity LED on each GPU shroud.
    const active = Math.floor(elapsedMs / 350 + slot.index) % 2 === 0;
    graphics
      .fillStyle(active ? mint : amber)
      .fillRect(slot.x + 4, slot.y + 7, 3, 2);
  }
}
