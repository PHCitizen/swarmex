import type Phaser from "phaser";
import { type Area, buildingBounds } from "./building";
import {
  fitGpuFarmSign,
  gpuFarmBounds,
  gpuFarmName,
  solarFarmBounds,
  solarFarmTelemetry,
  solarSpectrumSegments,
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

const solarTitlePlaque = {
  x: solarFarmBounds.x + 8,
  y: solarFarmBounds.y + 8,
  width: 47,
  height: 12,
} as const;

const solarKwhPlaque = {
  x: solarFarmBounds.x + 58,
  y: solarFarmBounds.y + 8,
  width: 40,
  height: 12,
} as const;

const solarGridPlaque = {
  x: solarFarmBounds.x + 122,
  y: solarFarmBounds.y + 8,
  width: 22,
  height: 12,
} as const;

const solarPanelSlots = [
  solarFarmBounds.y + 23,
  solarFarmBounds.y + 60,
].flatMap((py, row) =>
  [solarFarmBounds.x + 12, solarFarmBounds.x + 52].map((px, col) => ({
    index: row * 2 + col,
    x: px,
    y: py,
    width: 34,
    height: 30,
  })),
);

const solarInverter = {
  x: solarFarmBounds.x + 98,
  y: solarFarmBounds.y + 20,
  width: 46,
  height: 72,
} as const;

const solarSpectrumBar = {
  x: solarFarmBounds.x + 10,
  y: solarFarmBounds.y + 95,
  width: 136,
  height: 11,
  segmentCount: 22,
  segmentWidth: 5,
  segmentGap: 1,
} as const;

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

  // Title plaque ("SOLAR FARM").
  art
    .fillStyle(ink)
    .fillRect(
      solarTitlePlaque.x,
      solarTitlePlaque.y,
      solarTitlePlaque.width,
      solarTitlePlaque.height,
    );
  art
    .fillStyle(plaqueBg)
    .fillRect(
      solarTitlePlaque.x + 1,
      solarTitlePlaque.y + 1,
      solarTitlePlaque.width - 2,
      solarTitlePlaque.height - 2,
    );
  art
    .fillStyle(mint)
    .fillRect(
      solarTitlePlaque.x + 2,
      solarTitlePlaque.y + 1,
      solarTitlePlaque.width - 4,
      1,
    );
  art.fillStyle(0xd4e8eb);
  for (const pixel of pixelLettering("SOLAR FARM", 1)) {
    art.fillRect(
      solarTitlePlaque.x + 4 + pixel.x,
      solarTitlePlaque.y + 3 + pixel.y,
      pixel.size,
      pixel.size,
    );
  }

  // Variable KWH telemetry plaque frame.
  art
    .fillStyle(ink)
    .fillRect(
      solarKwhPlaque.x,
      solarKwhPlaque.y,
      solarKwhPlaque.width,
      solarKwhPlaque.height,
    );
  art
    .fillStyle(plaqueBg)
    .fillRect(
      solarKwhPlaque.x + 1,
      solarKwhPlaque.y + 1,
      solarKwhPlaque.width - 2,
      solarKwhPlaque.height - 2,
    );
  art
    .fillStyle(steel)
    .fillRect(
      solarKwhPlaque.x + 2,
      solarKwhPlaque.y + solarKwhPlaque.height - 2,
      solarKwhPlaque.width - 4,
      1,
    );

  // Auxiliary grid-sync indicator housing.
  art
    .fillStyle(ink)
    .fillRect(
      solarGridPlaque.x,
      solarGridPlaque.y,
      solarGridPlaque.width,
      solarGridPlaque.height,
    );
  art
    .fillStyle(plaqueBg)
    .fillRect(
      solarGridPlaque.x + 1,
      solarGridPlaque.y + 1,
      solarGridPlaque.width - 2,
      solarGridPlaque.height - 2,
    );

  // 2x2 sun-tracking solar panel mounting pits & pedestals on the west side.
  for (const slot of solarPanelSlots) {
    art.fillStyle(ink).fillRect(slot.x, slot.y, slot.width, slot.height);
    art
      .fillStyle(0x16242d)
      .fillRect(slot.x + 1, slot.y + 1, slot.width - 2, slot.height - 2);
    art.fillStyle(steel).fillRect(slot.x + 3, slot.y + 7, slot.width - 6, 2);
    art.fillStyle(steel).fillRect(slot.x + 3, slot.y + 21, slot.width - 6, 2);
    art.fillStyle(lip).fillRect(slot.x + 14, slot.y + 11, 6, 8);
    art.fillStyle(ink).fillRect(slot.x + 15, slot.y + 12, 4, 6);
  }

  // Power inverter / DC bus cabinet on the east side feeding the north conduits.
  const { x: genX, y: genY, width: genW, height: genH } = solarInverter;
  art.fillStyle(ink).fillRect(genX + 2, genY + 3, genW, genH);
  art.fillStyle(steel).fillRect(genX, genY, genW, genH);
  art.fillStyle(0x2a3f4a).fillRect(genX + 2, genY + 2, genW - 4, genH - 4);
  art.fillStyle(lip).fillRect(genX + 2, genY + 2, genW - 4, 1);

  // Recessed cooling turbine well.
  art.fillStyle(steel).fillCircle(genX + 14, genY + 14, 9);
  art.fillStyle(plaqueBg).fillCircle(genX + 14, genY + 14, 8);

  // Upper-right mechanical louver bay.
  art.fillStyle(ink).fillRect(genX + 27, genY + 6, 13, 17);
  art.fillStyle(0x15222b).fillRect(genX + 28, genY + 7, 11, 15);

  // Middle DC charge bus window.
  art.fillStyle(ink).fillRect(genX + 6, genY + 26, 34, 9);
  art.fillStyle(0x13222c).fillRect(genX + 7, genY + 27, 32, 7);

  // Lower load telemetry screen frame.
  art.fillStyle(ink).fillRect(genX + 6, genY + 39, 34, 27);
  art.fillStyle(0x13222c).fillRect(genX + 7, genY + 40, 32, 25);

  // Power bus trace leading from inverter up to the east conduit junction.
  art.fillStyle(ink).fillRect(x + 111, y + 6, 4, 14);
  art.fillStyle(0x1d313b).fillRect(x + 112, y + 6, 2, 14);

  // Full-width red-to-green supply spectrum gauge housing.
  art
    .fillStyle(ink)
    .fillRect(
      solarSpectrumBar.x,
      solarSpectrumBar.y,
      solarSpectrumBar.width,
      solarSpectrumBar.height,
    );
  art
    .fillStyle(plaqueBg)
    .fillRect(
      solarSpectrumBar.x + 1,
      solarSpectrumBar.y + 1,
      solarSpectrumBar.width - 2,
      solarSpectrumBar.height - 2,
    );
  art
    .fillStyle(lip)
    .fillRect(
      solarSpectrumBar.x + 2,
      solarSpectrumBar.y + 1,
      solarSpectrumBar.width - 4,
      1,
    );
}

function drawSpinningFan(
  graphics: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  angle: number,
  outerRadius = 8.5,
  hubColor: number = mint,
) {
  const bladeCount = 4;

  for (let i = 0; i < bladeCount; i++) {
    const a = angle + (i * Math.PI * 2) / bladeCount;
    const x1 = cx + Math.cos(a) * outerRadius;
    const y1 = cy + Math.sin(a) * outerRadius;
    const x2 = cx + Math.cos(a + 0.58) * outerRadius;
    const y2 = cy + Math.sin(a + 0.58) * outerRadius;
    const xl = cx + Math.cos(a + 0.16) * outerRadius;
    const yl = cy + Math.sin(a + 0.16) * outerRadius;

    graphics.fillStyle(bladeDark).fillTriangle(cx, cy, x1, y1, x2, y2);
    graphics.fillStyle(bladeLight).fillTriangle(cx, cy, x1, y1, xl, yl);
  }

  graphics.fillStyle(ink).fillCircle(cx, cy, 3);
  graphics.fillStyle(lip).fillCircle(cx, cy, 2);
  graphics.fillStyle(hubColor).fillRect(cx - 1, cy - 1, 1, 1);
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

function drawSolarPanelRig(
  graphics: Phaser.GameObjects.Graphics,
  slot: (typeof solarPanelSlots)[number],
  elapsedMs: number,
  supplyRatio: number,
  trackerTilt: number,
  spectrumColor: number,
) {
  const localTilt =
    trackerTilt + 0.15 * Math.sin(elapsedMs / 900 + slot.index * 1.1);
  const tiltX = localTilt * 2.1;
  const tiltY = -Math.abs(localTilt) * 0.7;
  const panelW = 28;
  const panelH = 24;
  const panelX = slot.x + 3 + tiltX;
  const panelY = slot.y + 3 + tiltY;

  // Extending/retracting hydraulic tracker piston linking pedestal to panel.
  const pivotX = slot.x + 17;
  const pivotY = slot.y + 15;
  const armEndX = panelX + panelW / 2;
  graphics
    .fillStyle(amber)
    .fillRect(
      Math.min(pivotX, armEndX),
      pivotY - 1,
      Math.max(2, Math.abs(armEndX - pivotX) + 2),
      2,
    );

  // Rotating servo gear/cam on the fixed lower rail.
  const camX = slot.x + 5;
  const camY = slot.y + 22;
  const camAngle = elapsedMs / 480 + slot.index * 0.8;
  graphics.fillStyle(lip).fillCircle(camX, camY, 2.2);
  graphics
    .fillStyle(ink)
    .fillRect(
      camX + Math.cos(camAngle) * 1.5 - 0.5,
      camY + Math.sin(camAngle) * 1.5 - 0.5,
      1,
      1,
    );

  // Dynamic drop shadow opposite tilt direction.
  graphics
    .fillStyle(0x0a1215, 0.55)
    .fillRect(panelX - tiltX * 0.6 + 1, panelY + 2, panelW, panelH);

  // Tilting solar array frame & photovoltaic grid.
  graphics.fillStyle(ink).fillRect(panelX, panelY, panelW, panelH);
  graphics
    .fillStyle(steel)
    .fillRect(panelX + 1, panelY + 1, panelW - 2, panelH - 2);
  graphics
    .fillStyle(0x1b3a54)
    .fillRect(panelX + 2, panelY + 3, panelW - 4, panelH - 5);

  for (let gx = panelX + 7; gx < panelX + panelW - 3; gx += 5) {
    graphics.fillStyle(0x3a7090).fillRect(gx, panelY + 3, 1, panelH - 5);
  }
  for (let gy = panelY + 8; gy < panelY + panelH - 3; gy += 5) {
    graphics.fillStyle(0x3a7090).fillRect(panelX + 2, gy, panelW - 4, 1);
  }

  // Animated diagonal solar irradiance glint sweeping across the cells.
  const cellW = panelW - 4;
  const cellH = panelH - 5;
  const glintCycle =
    ((elapsedMs / 1700 + slot.index * 0.25) % 1) * (cellW + 10);
  const glintAlpha = 0.14 + supplyRatio * 0.36;
  for (let row = 0; row < cellH; row += 3) {
    const gx = panelX + 2 + glintCycle - row * 0.5;
    const clippedX = Math.max(panelX + 2, gx);
    const clippedEnd = Math.min(panelX + 2 + cellW, gx + 4);
    if (clippedEnd > clippedX) {
      graphics
        .fillStyle(0xb9f5ff, glintAlpha)
        .fillRect(clippedX, panelY + 3 + row, clippedEnd - clippedX, 2);
    }
  }

  // Supply-colored edge indicator bar on top lip of each panel.
  graphics
    .fillStyle(spectrumColor)
    .fillRect(panelX + 3, panelY + 1, panelW - 6, 1);
}

/**
 * Draws the live Solar Farm telemetry (variable KWH readout, red-to-green
 * supply spectrum bar), sun-tracking panel rigs, spinning inverter turbine,
 * reciprocating louvers, and DC power pulses feeding the GPU Farm.
 */
export function drawSolarFarmDynamic(
  graphics: Phaser.GameObjects.Graphics,
  elapsedMs: number,
) {
  const telemetry = solarFarmTelemetry(elapsedMs);
  const { supplyRatio, kwhLabel, spectrumColor, trackerTilt, activitySpeed } =
    telemetry;

  // Variable KWH readout and top supply accent strip.
  graphics
    .fillStyle(spectrumColor)
    .fillRect(
      solarKwhPlaque.x + 2,
      solarKwhPlaque.y + 1,
      solarKwhPlaque.width - 4,
      1,
    );
  const kwhWidth = kwhLabel.length * 4 - 1;
  const kwhX =
    solarKwhPlaque.x + Math.round((solarKwhPlaque.width - kwhWidth) / 2);
  const kwhY = solarKwhPlaque.y + 4;
  graphics.fillStyle(spectrumColor);
  for (const pixel of pixelLettering(kwhLabel, 1)) {
    graphics.fillRect(kwhX + pixel.x, kwhY + pixel.y, pixel.size, pixel.size);
  }

  // Grid-sync pulse indicators on the top-right bay.
  const pulseStep = Math.floor((elapsedMs / 280) * activitySpeed) % 3;
  for (let i = 0; i < 3; i++) {
    graphics
      .fillStyle(i === pulseStep ? spectrumColor : 0x283e4a)
      .fillRect(solarGridPlaque.x + 4 + i * 5, solarGridPlaque.y + 4, 3, 4);
  }

  // 2x2 sun-tracking solar panels.
  for (const slot of solarPanelSlots) {
    drawSolarPanelRig(
      graphics,
      slot,
      elapsedMs,
      supplyRatio,
      trackerTilt,
      spectrumColor,
    );
  }

  // Inverter spinning cooling turbine (RPM scales with supply).
  const { x: genX, y: genY } = solarInverter;
  const turbineAngle = (elapsedMs / 210) * activitySpeed;
  drawSpinningFan(
    graphics,
    genX + 14,
    genY + 14,
    turbineAngle,
    6.8,
    spectrumColor,
  );

  // Reciprocating louver slats and vertical regulator piston.
  const louverWave = (Math.sin(elapsedMs / 420) + 1) / 2;
  const slatHeight = louverWave > 0.5 ? 2 : 1;
  for (let i = 0; i < 3; i++) {
    graphics
      .fillStyle(lip)
      .fillRect(genX + 29, genY + 8 + i * 4, 6, slatHeight);
  }
  const pistonY = genY + 8 + Math.round(louverWave * 10);
  graphics.fillStyle(spectrumColor).fillRect(genX + 36, pistonY, 2, 3);

  // Flowing DC charge pulses inside the middle inverter bus window.
  const busStart = genX + 8;
  const busWidth = 30;
  for (let i = 0; i < 3; i++) {
    const px =
      busStart +
      (((elapsedMs / 45) * activitySpeed + i * (busWidth / 3)) %
        (busWidth - 4));
    graphics.fillStyle(spectrumColor).fillRect(px, genY + 29, 4, 3);
  }

  // Animated supply load equalizer bars on lower inverter display.
  const barCount = 5;
  for (let i = 0; i < barCount; i++) {
    const ripple = 0.16 * Math.sin((elapsedMs / 240) * activitySpeed + i * 1.3);
    const barLevel = Math.min(1, Math.max(0.12, supplyRatio + ripple));
    const barH = Math.round(barLevel * 19);
    const bx = genX + 9 + i * 6;
    const by = genY + 63 - barH;
    graphics.fillStyle(0x1f3542).fillRect(bx, genY + 44, 4, 19);
    graphics.fillStyle(spectrumColor).fillRect(bx, by, 4, barH);
  }

  // Flowing power pulses up the internal bus trace and vertical DC conduits to GPU Farm.
  const { y: solarY } = solarFarmBounds;
  const traceOffset = ((elapsedMs / 75) * activitySpeed) % 12;
  graphics
    .fillStyle(spectrumColor)
    .fillRect(solarFarmBounds.x + 112, solarY + 18 - traceOffset, 2, 3);

  const conduitTop = gpuFarmBounds.y + gpuFarmBounds.height - 1;
  const conduitBottom = solarFarmBounds.y + 1;
  const conduitSpan = conduitBottom - conduitTop;
  for (const cx of solarConduitsX) {
    for (const offsetX of [4, 10]) {
      for (let p = 0; p < 2; p++) {
        const travel =
          ((elapsedMs / 55) * activitySpeed + p * (conduitSpan / 2)) %
          (conduitSpan - 3);
        const py = conduitBottom - 3 - travel;
        graphics
          .fillStyle(offsetX === 4 ? spectrumColor : mint)
          .fillRect(cx + offsetX + 1, py, 2, 3);
      }
    }
  }

  // Red-to-green supply spectrum bar along the south apron.
  const segments = solarSpectrumSegments(
    supplyRatio,
    solarSpectrumBar.segmentCount,
  );
  const segStartX = solarSpectrumBar.x + 3;
  const segY = solarSpectrumBar.y + 3;
  const stepX = solarSpectrumBar.segmentWidth + solarSpectrumBar.segmentGap;
  for (const segment of segments) {
    const sx = segStartX + segment.index * stepX;
    graphics
      .fillStyle(segment.color, segment.lit ? 1 : 0.2)
      .fillRect(sx, segY, solarSpectrumBar.segmentWidth, 5);
    if (segment.lit) {
      graphics
        .fillStyle(0xffffff, 0.35)
        .fillRect(sx, segY, solarSpectrumBar.segmentWidth, 1);
    }
    if (segment.activeEdge) {
      const markerX = sx + Math.floor(solarSpectrumBar.segmentWidth / 2);
      graphics.fillStyle(0xfff2cf).fillRect(markerX, segY - 2, 1, 9);
    }
  }
}
