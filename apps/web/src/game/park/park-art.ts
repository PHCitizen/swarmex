import type Phaser from "phaser";
import { pixelLettering } from "../building/pixel-lettering";
import {
  type ParkAttraction,
  parkArcadeWalk,
  parkAttractions,
  parkBoulevard,
  parkConnectors,
  parkGardenWalk,
} from "./park-layout";

const ink = 0x101d2a;
const steel = 0x52697b;
const lip = 0x95adb6;
const mint = 0x74ead8;
const amber = 0xffbf53;
const coral = 0xf47b68;
const periwinkle = 0xa8adff;
const paver = 0x3a4f5d;
const paverDark = 0x304553;
const seam = 0x2a3f4a;
const foliageDark = 0x2e645b;
const foliageMid = 0x3b7b6f;
const foliageLight = 0x82b596;
const timberDark = 0x986447;
const timberLight = 0xd19867;
const highlight = 0xe9f5f2;

function drawPaver(
  graphics: Phaser.GameObjects.Graphics,
  area: { x: number; y: number; width: number; height: number },
  accent: number,
) {
  const { x, y, width, height } = area;
  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics.fillStyle(paver).fillRect(x + 1, y + 1, width - 2, height - 2);
  graphics.fillStyle(accent, 0.25).fillRect(x + 1, y + 1, width - 2, 1);
  graphics.fillStyle(seam, 0.55);
  for (let px = x + 7; px < x + width - 3; px += 9) {
    graphics.fillRect(px, y + 1, 1, height - 2);
  }
  for (let py = y + 7; py < y + height - 3; py += 9) {
    graphics.fillRect(x + 1, py, width - 2, 1);
  }
}

function drawTree(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  variant: 0 | 1,
) {
  graphics.fillStyle(0x0a1215, 0.42).fillCircle(x + 2, y + 3, 8);
  graphics.fillStyle(ink).fillRect(x - 4, y + 1, 8, 5);
  graphics.fillStyle(0x233835).fillRect(x - 3, y + 2, 6, 3);
  graphics.fillStyle(0x8c5a3c).fillRect(x - 1, y - 2, 3, 6);
  graphics.fillStyle(foliageDark).fillRect(x - 6, y - 9, 12, 8);
  graphics.fillStyle(foliageMid).fillRect(x - 8, y - 7, 16, 4);
  graphics.fillStyle(foliageLight).fillRect(x - 4 + variant * 2, y - 10, 7, 4);
}

function drawPlanter(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  accent: number,
) {
  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics.fillStyle(timberDark).fillRect(x + 1, y + 1, width - 2, height - 2);
  graphics.fillStyle(timberLight).fillRect(x + 2, y + 2, width - 4, 2);
  graphics.fillStyle(foliageMid).fillRect(x + 2, y + 4, width - 4, height - 6);
  graphics
    .fillStyle(accent)
    .fillRect(x + Math.floor(width / 2) - 1, y + 4, 2, 2);
}

function drawLamp(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  accent: number,
) {
  graphics.fillStyle(ink).fillRect(x - 1, y - 11, 2, 11);
  graphics.fillStyle(steel).fillRect(x - 1, y - 11, 1, 11);
  graphics.fillStyle(accent).fillRect(x - 2, y - 13, 5, 2);
  graphics.fillStyle(accent, 0.16).fillRect(x - 4, y - 16, 9, 4);
}

function drawBench(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
) {
  graphics.fillStyle(ink).fillRect(x - 10, y - 2, 20, 11);
  graphics.fillStyle(steel).fillRect(x - 9, y - 1, 18, 2);
  graphics.fillStyle(steel).fillRect(x - 9, y + 6, 18, 2);
  graphics.fillStyle(lip).fillRect(x - 8, y - 1, 16, 1);
  graphics.fillStyle(timberDark).fillRect(x - 8, y + 1, 16, 5);
  graphics.fillStyle(timberLight).fillRect(x - 7, y + 2, 14, 3);
}

function drawCoin(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  radius: number,
  color: number,
) {
  graphics.fillStyle(ink).fillCircle(x, y + 1, radius + 1);
  graphics.fillStyle(color).fillCircle(x, y, radius);
  graphics
    .fillStyle(ink, 0.7)
    .fillRect(x - 1, y - radius + 2, 2, radius * 2 - 4);
}

function drawPlaque(
  graphics: Phaser.GameObjects.Graphics,
  attraction: ParkAttraction,
  y: number,
) {
  const { label, area, accent } = attraction;
  const maxWidth = area.width - 8;
  const size =
    [2, 1.5, 1].find((candidate) => label.length * 4 * candidate <= maxWidth) ??
    1;
  const width = Math.ceil(label.length * 4 * size) + 8;
  const height = Math.ceil(5 * size) + 7;
  const x = area.x + Math.floor((area.width - width) / 2);
  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics.fillStyle(0x172530).fillRect(x + 1, y + 1, width - 2, height - 2);
  graphics.fillStyle(accent).fillRect(x + 1, y + 1, width - 2, 1);
  graphics.fillStyle(highlight);
  for (const pixel of pixelLettering(label, size)) {
    graphics.fillRect(x + 4 + pixel.x, y + 4 + pixel.y, pixel.size, pixel.size);
  }
}

function drawGardenDetails(
  graphics: Phaser.GameObjects.Graphics,
  attraction: ParkAttraction,
) {
  attraction.solids.forEach((solid, index) => {
    if (index % 2 === 0) {
      drawPlanter(graphics, solid.x, solid.y, solid.width, solid.height, mint);
    } else {
      drawCoin(
        graphics,
        solid.x + Math.floor(solid.width / 2),
        solid.y + Math.floor(solid.height / 2),
        6,
        index % 4 === 1 ? amber : periwinkle,
      );
      graphics
        .fillStyle(foliageDark, 0.7)
        .fillRect(solid.x + 2, solid.y + solid.height - 4, solid.width - 4, 3);
    }
  });
  drawTree(graphics, -176, -214, 0);
  drawTree(graphics, -112, -214, 1);
  drawTree(graphics, -176, -166, 1);
  drawTree(graphics, -112, -166, 0);
  drawBench(graphics, -166, -204);
  drawBench(graphics, -124, -204);
  drawLamp(graphics, -150, -250, mint);
  drawLamp(graphics, -140, -150, amber);
}

function drawArcadeDetails(
  graphics: Phaser.GameObjects.Graphics,
  attraction: ParkAttraction,
) {
  attraction.solids.forEach((solid, index) => {
    graphics
      .fillStyle(ink)
      .fillRect(solid.x, solid.y, solid.width, solid.height);
    graphics
      .fillStyle(index === 0 ? 0x2d3a5a : 0x303a52)
      .fillRect(solid.x + 2, solid.y + 2, solid.width - 4, solid.height - 4);
    graphics
      .fillStyle(lip, 0.7)
      .fillRect(solid.x + 2, solid.y + 2, solid.width - 4, 1);
    // Rows of glowing arcade cabinets face the central walk.
    for (let row = solid.y + 10; row < solid.y + solid.height - 8; row += 14) {
      for (let col = solid.x + 5; col < solid.x + solid.width - 6; col += 8) {
        graphics.fillStyle(ink).fillRect(col, row, 5, 7);
        graphics
          .fillStyle(row % 28 < 14 ? periwinkle : coral)
          .fillRect(col + 1, row + 1, 3, 4);
        graphics.fillStyle(amber).fillRect(col + 1, row + 6, 3, 1);
      }
    }
    graphics
      .fillStyle(attraction.accent)
      .fillRect(solid.x + 2, solid.y + 4, solid.width - 4, 2);
  });
  drawLamp(graphics, -60, -248, periwinkle);
  drawLamp(graphics, -50, -150, amber);
  drawCoin(graphics, -66, -242, 4, amber);
  drawCoin(graphics, -44, -242, 4, coral);
}

function drawGalleryDetails(
  graphics: Phaser.GameObjects.Graphics,
  attraction: ParkAttraction,
) {
  attraction.solids.forEach((solid, wing) => {
    graphics
      .fillStyle(ink)
      .fillRect(solid.x, solid.y, solid.width, solid.height);
    graphics
      .fillStyle(wing === 0 ? 0x3b3a52 : 0x35354b)
      .fillRect(solid.x + 2, solid.y + 2, solid.width - 4, solid.height - 4);
    graphics
      .fillStyle(lip, 0.5)
      .fillRect(solid.x + 2, solid.y + 2, solid.width - 4, 1);
    for (let row = solid.y + 8; row < solid.y + solid.height - 10; row += 22) {
      graphics.fillStyle(ink).fillRect(solid.x + 5, row, solid.width - 10, 15);
      graphics
        .fillStyle(0x0f1a22)
        .fillRect(solid.x + 6, row + 1, solid.width - 12, 13);
      const artColor = (row / 22 + wing) % 2 === 0 ? mint : coral;
      graphics
        .fillStyle(artColor)
        .fillRect(solid.x + 8, row + 3, solid.width - 16, 7);
      graphics
        .fillStyle(ink, 0.55)
        .fillRect(solid.x + 10, row + 5, solid.width - 20, 2);
      graphics
        .fillStyle(amber)
        .fillRect(solid.x + solid.width - 12, row + 10, 3, 2);
    }
  });
  // A lit portal over the central walk marks the entrance.
  graphics.fillStyle(ink).fillRect(-158, -114, 26, 4);
  graphics.fillStyle(attraction.accent).fillRect(-157, -113, 24, 1);
  drawLamp(graphics, -150, -100, coral);
  drawLamp(graphics, -140, -40, mint);
}

function drawMiningDetails(
  graphics: Phaser.GameObjects.Graphics,
  attraction: ParkAttraction,
) {
  attraction.solids.forEach((solid, index) => {
    graphics
      .fillStyle(ink)
      .fillRect(solid.x, solid.y, solid.width, solid.height);
    graphics
      .fillStyle(0x3a352a)
      .fillRect(solid.x + 2, solid.y + 2, solid.width - 4, solid.height - 4);
    graphics
      .fillStyle(steel)
      .fillRect(solid.x + 2, solid.y + 2, solid.width - 4, 1);
    for (let row = solid.y + 8; row < solid.y + solid.height - 8; row += 12) {
      graphics.fillStyle(ink).fillRect(solid.x + 4, row, solid.width - 8, 8);
      graphics
        .fillStyle(0x1b2328)
        .fillRect(solid.x + 5, row + 1, solid.width - 10, 6);
      graphics.fillStyle(amber, 0.85).fillCircle(solid.x + 9, row + 4, 1.5);
      graphics
        .fillStyle(index === 0 ? mint : coral)
        .fillRect(solid.x + solid.width - 9, row + 3, 2, 2);
      graphics.fillStyle(steel, 0.5);
      for (let fan = 0; fan < 4; fan++) {
        graphics.fillRect(solid.x + 14 + fan * 4, row + 3, 1, 2);
      }
    }
  });
  // Rails and a mine cart at the south pad.
  graphics.fillStyle(ink).fillRect(-62, -64, 14, 2);
  graphics.fillStyle(steel).fillRect(-62, -64, 14, 1);
  graphics.fillStyle(ink).fillRect(-62, 0, 14, 2);
  graphics.fillStyle(steel).fillRect(-62, 0, 14, 1);
  graphics.fillStyle(ink).fillRect(-56, -18, 12, 8);
  graphics.fillStyle(0x7a4f3a).fillRect(-55, -17, 10, 6);
  graphics.fillStyle(amber).fillRect(-53, -16, 3, 3);
  drawCoin(graphics, -74, -8, 4, amber);
  drawCoin(graphics, -38, -8, 4, mint);
  drawLamp(graphics, -55, -118, amber);
}

function drawPlazaDetails(
  graphics: Phaser.GameObjects.Graphics,
  attraction: ParkAttraction,
) {
  // Fountain.
  const fountain = attraction.solids[0];
  if (fountain) {
    const cx = fountain.x + Math.floor(fountain.width / 2);
    const cy = fountain.y + Math.floor(fountain.height / 2);
    graphics.fillStyle(ink).fillEllipse(cx, cy + 2, 20, 8);
    graphics.fillStyle(0x516a72).fillEllipse(cx, cy, 20, 8);
    graphics.fillStyle(0x34888e).fillEllipse(cx, cy - 1, 16, 6);
    graphics.fillStyle(mint, 0.8).fillRect(cx - 1, cy - 8, 2, 6);
    graphics.fillStyle(mint, 0.55).fillCircle(cx, cy - 9, 2);
  }
  // Four market kiosks: shop, cafe, swap, and mint.
  const stalls = attraction.solids.slice(1);
  const labels = ["SHOP", "CAFE", "SWAP", "MINT"];
  const colors = [mint, amber, periwinkle, coral];
  stalls.forEach((stall, index) => {
    graphics
      .fillStyle(ink)
      .fillRect(stall.x, stall.y, stall.width, stall.height);
    graphics
      .fillStyle(0x2c3f49)
      .fillRect(stall.x + 1, stall.y + 1, stall.width - 2, stall.height - 2);
    graphics
      .fillStyle(colors[index])
      .fillRect(stall.x + 1, stall.y + 1, stall.width - 2, 3);
    for (
      let stripe = stall.x + 2;
      stripe < stall.x + stall.width - 2;
      stripe += 5
    ) {
      graphics.fillStyle(ink, 0.5).fillRect(stripe, stall.y + 2, 2, 2);
    }
    graphics
      .fillStyle(0x1b2b33)
      .fillRect(stall.x + 3, stall.y + 6, stall.width - 6, 5);
    graphics.fillStyle(colors[index], 0.9);
    for (const pixel of pixelLettering(labels[index], 1)) {
      graphics.fillRect(
        stall.x + 5 + pixel.x,
        stall.y + 7 + pixel.y,
        pixel.size,
        pixel.size,
      );
    }
  });
  // Lip around the plaza and a small stage on the west edge.
  graphics.fillStyle(attraction.accent, 0.35).fillRect(172, 316, 169, 2);
  graphics.fillStyle(ink).fillRect(178, 404, 24, 10);
  graphics.fillStyle(0x3a4d63).fillRect(179, 405, 22, 8);
  graphics.fillStyle(amber).fillRect(180, 406, 20, 1);
  drawBench(graphics, 230, 360);
  drawBench(graphics, 282, 412);
  drawLamp(graphics, 190, 372, amber);
  drawLamp(graphics, 322, 372, mint);
  drawTree(graphics, 328, 348, 0);
  drawTree(graphics, 184, 412, 1);
}

function drawPlaygroundDetails(
  graphics: Phaser.GameObjects.Graphics,
  attraction: ParkAttraction,
) {
  attraction.solids.forEach((solid, index) => {
    graphics
      .fillStyle(ink)
      .fillRect(solid.x, solid.y, solid.width, solid.height);
    switch (index) {
      case 0: {
        // Slide.
        graphics
          .fillStyle(coral)
          .fillRect(solid.x + 2, solid.y + 2, solid.width - 12, 10);
        graphics
          .fillStyle(amber)
          .fillRect(solid.x + solid.width - 16, solid.y + 7, 14, 5);
        graphics.fillStyle(lip).fillRect(solid.x + 2, solid.y + 2, 6, 2);
        break;
      }
      case 1: {
        // Swings.
        graphics.fillStyle(steel).fillRect(solid.x + 2, solid.y + 2, 2, 12);
        graphics
          .fillStyle(steel)
          .fillRect(solid.x + solid.width - 4, solid.y + 2, 2, 12);
        graphics
          .fillStyle(steel)
          .fillRect(solid.x + 2, solid.y + 2, solid.width - 4, 2);
        graphics.fillStyle(ink).fillRect(solid.x + 10, solid.y + 4, 1, 8);
        graphics.fillStyle(ink).fillRect(solid.x + 20, solid.y + 4, 1, 8);
        graphics.fillStyle(mint).fillRect(solid.x + 8, solid.y + 11, 5, 2);
        graphics.fillStyle(amber).fillRect(solid.x + 18, solid.y + 11, 5, 2);
        break;
      }
      case 2: {
        // Sandbox with token shapes.
        graphics
          .fillStyle(timberDark)
          .fillRect(
            solid.x + 1,
            solid.y + 1,
            solid.width - 2,
            solid.height - 2,
          );
        graphics
          .fillStyle(0x8a6742)
          .fillRect(
            solid.x + 3,
            solid.y + 3,
            solid.width - 6,
            solid.height - 6,
          );
        graphics.fillStyle(amber).fillRect(solid.x + 6, solid.y + 6, 3, 3);
        graphics.fillStyle(mint).fillCircle(solid.x + 16, solid.y + 8, 2);
        graphics.fillStyle(coral).fillRect(solid.x + 22, solid.y + 6, 3, 3);
        break;
      }
      case 3: {
        // Climbing frame.
        graphics
          .fillStyle(periwinkle)
          .fillRect(solid.x + 2, solid.y + 2, 3, 10);
        graphics
          .fillStyle(periwinkle)
          .fillRect(solid.x + 10, solid.y + 2, 3, 10);
        graphics
          .fillStyle(periwinkle)
          .fillRect(solid.x + 18, solid.y + 2, 3, 10);
        graphics.fillStyle(amber).fillRect(solid.x + 2, solid.y + 5, 19, 1);
        graphics.fillStyle(mint).fillRect(solid.x + 2, solid.y + 8, 19, 1);
        break;
      }
      case 4: {
        // Spring rider.
        graphics.fillStyle(steel).fillRect(solid.x + 12, solid.y + 6, 4, 6);
        graphics.fillStyle(coral).fillEllipse(solid.x + 14, solid.y + 5, 12, 7);
        graphics.fillStyle(ink).fillCircle(solid.x + 12, solid.y + 4, 1);
        break;
      }
      default: {
        // Seesaw.
        graphics
          .fillStyle(steel)
          .fillTriangle(
            solid.x + 13,
            solid.y + 10,
            solid.x + 17,
            solid.y + 10,
            solid.x + 15,
            solid.y + 3,
          );
        graphics
          .fillStyle(amber)
          .fillRect(solid.x + 2, solid.y + 3, solid.width - 4, 2);
        graphics
          .fillStyle(ink)
          .fillRect(solid.x + solid.width - 6, solid.y + 2, 4, 2);
      }
    }
  });
  drawLamp(graphics, -168, 392, coral);
  drawLamp(graphics, -36, 392, mint);
  drawTree(graphics, -178, 440, 0);
  drawTree(graphics, -28, 440, 1);
  drawBench(graphics, -96, 438);
}

function drawLoungeDetails(
  graphics: Phaser.GameObjects.Graphics,
  attraction: ParkAttraction,
) {
  // Glass canopy ribs above the terrace, tinted with the lounge accent.
  graphics.fillStyle(attraction.accent, 0.28).fillRect(-158, 235, 132, 5);
  graphics.fillStyle(attraction.accent, 0.18).fillRect(-158, 253, 132, 5);
  for (let x = -156; x < -26; x += 14) {
    graphics.fillStyle(steel).fillRect(x, 235, 1, 5);
    graphics.fillStyle(steel).fillRect(x, 253, 1, 5);
    graphics.fillStyle(amber).fillCircle(x + 7, 240, 1);
    graphics.fillStyle(mint).fillCircle(x + 7, 252, 1);
  }
  // Couches and planters tucked under the canopy.
  for (const x of [-150, -118, -86, -54, -32]) {
    graphics.fillStyle(ink).fillRect(x - 4, 237, 10, 3);
    graphics.fillStyle(coral).fillRect(x - 3, 238, 8, 2);
  }
  drawPlanter(graphics, -160, 236, 12, 4, mint);
  drawPlanter(graphics, -24, 236, 6, 4, amber);
  drawLamp(graphics, -148, 247, attraction.accent);
  drawLamp(graphics, -40, 247, amber);
}

const drawDetail: Record<
  ParkAttraction["id"],
  (graphics: Phaser.GameObjects.Graphics, attraction: ParkAttraction) => void
> = {
  "token-garden": drawGardenDetails,
  "trading-arcade": drawArcadeDetails,
  "nft-gallery": drawGalleryDetails,
  "mining-zone": drawMiningDetails,
  "crypto-plaza": drawPlazaDetails,
  playground: drawPlaygroundDetails,
  "staking-lounge": drawLoungeDetails,
};

const baseColors: Record<ParkAttraction["id"], number> = {
  "token-garden": 0x223f38,
  "trading-arcade": 0x253248,
  "nft-gallery": 0x2a2b3f,
  "mining-zone": 0x2b2b25,
  "crypto-plaza": 0x243843,
  playground: 0x2b3a33,
  "staking-lounge": 0x23384a,
};

/** Draws the SWARMEX Park attractions, their paving, props, and signs. */
export function drawPark(scene: Phaser.Scene) {
  const ground = scene.add.graphics().setDepth(0);

  for (const attraction of parkAttractions) {
    const { area, accent } = attraction;
    ground
      .fillStyle(ink)
      .fillRect(area.x - 2, area.y - 2, area.width + 4, area.height + 4);
    ground
      .fillStyle(baseColors[attraction.id])
      .fillRect(area.x, area.y, area.width, area.height);
    ground.fillStyle(accent, 0.35).fillRect(area.x, area.y, area.width, 1);
    ground
      .fillStyle(0x1b2f36, 0.55)
      .fillRect(area.x, area.y + area.height - 2, area.width, 2);
    // A clipped hedge frames the west garden plots.
    if (
      attraction.id === "token-garden" ||
      attraction.id === "nft-gallery" ||
      attraction.id === "playground"
    ) {
      ground.fillStyle(foliageDark, 0.8);
      for (let x = area.x + 4; x < area.x + area.width - 4; x += 7) {
        ground.fillRect(x, area.y + area.height - 5, 4, 2);
      }
    }
  }

  drawPaver(ground, parkBoulevard, mint);
  drawPaver(ground, parkGardenWalk, mint);
  drawPaver(ground, parkArcadeWalk, periwinkle);
  for (const connector of parkConnectors) {
    drawPaver(ground, connector, mint);
  }
  for (const attraction of parkAttractions) {
    for (const path of attraction.paths) {
      drawPaver(ground, path, attraction.accent);
    }
  }

  const details = scene.add.graphics().setDepth(1);
  for (const attraction of parkAttractions) {
    drawDetail[attraction.id](details, attraction);
    // The Staking Lounge reads from its loungers and parasols alone: it is the
    // one attraction without a name plaque.
    if (attraction.id !== "staking-lounge") {
      drawPlaque(details, attraction, attraction.area.y + 1);
    }
  }
  drawGateway(details);
}

// The park entrance sits on the boulevard the city promenade already feeds, so
// the wordmark is inlaid in the paving: nobody walks around it and the gateway
// adds no new footprint to the map.
const gateway = { x: -46, y: -141, width: 40, height: 14 } as const;

function drawGateway(graphics: Phaser.GameObjects.Graphics) {
  const { x, y, width, height } = gateway;
  // Inlaid stone plaque with a mint rim, level with the boulevard pavers.
  graphics.fillStyle(ink).fillRect(x - 1, y - 1, width + 2, height + 2);
  graphics.fillStyle(paverDark).fillRect(x, y, width, height);
  graphics.fillStyle(mint, 0.45).fillRect(x, y, width, 1);
  graphics.fillStyle(amber, 0.3).fillRect(x, y + height - 1, width, 1);
  graphics.fillStyle(highlight, 0.85);
  for (const pixel of pixelLettering("SWARMEX", 1)) {
    graphics.fillRect(x + 7 + pixel.x, y + 2 + pixel.y, pixel.size, pixel.size);
  }
  graphics.fillStyle(mint, 0.9);
  for (const pixel of pixelLettering("PARK", 1)) {
    graphics.fillRect(
      x + 13 + pixel.x,
      y + 8 + pixel.y,
      pixel.size,
      pixel.size,
    );
  }
  // Flanking bollards and planters frame the walk without narrowing it.
  for (const side of [-1, 1]) {
    const edgeY = side < 0 ? y - 6 : y + height + 1;
    graphics.fillStyle(ink).fillRect(x - 3, edgeY, 6, 6);
    graphics.fillStyle(steel).fillRect(x - 2, edgeY + 1, 4, 4);
    graphics.fillStyle(mint).fillRect(x - 1, edgeY + 2, 2, 2);
    graphics.fillStyle(ink).fillRect(x + width - 3, edgeY, 6, 6);
    graphics.fillStyle(steel).fillRect(x + width - 2, edgeY + 1, 4, 4);
    graphics.fillStyle(amber).fillRect(x + width - 1, edgeY + 2, 2, 2);
    drawPlanter(graphics, x + 4, edgeY, 14, 5, side < 0 ? mint : amber);
    drawPlanter(
      graphics,
      x + width - 20,
      edgeY,
      14,
      5,
      side < 0 ? amber : mint,
    );
  }
}
