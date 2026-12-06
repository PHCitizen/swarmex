import type Phaser from "phaser";
import { pixelLettering } from "../building/pixel-lettering";
import {
  fairArch,
  fairBenches,
  fairCarouselApron,
  fairCrossWalk,
  fairGateApron,
  fairLamps,
  fairLawnMain,
  fairLawnWest,
  fairMidway,
  fairSpokeEast,
  fairSpokeMid,
  fairSpokeWest,
  fairStallHeight,
  fairStalls,
  fairStallWidth,
  fairTrees,
  fairUpperWalk,
  fairWalkAreas,
  fairWheelApron,
} from "./fair-layout";
import { drawRidesMotion, drawRidesStatic } from "./fair-rides-art";

const ink = 0x101d2a;
const curb = 0x516a72;
const lip = 0x95adb6;
const paver = 0x3a4f5d;
const seam = 0x2a3f4a;
const mint = 0x74ead8;
const amber = 0xffbf53;
const coral = 0xf47b68;
const cream = 0xe9f5f2;
const foliageDark = 0x2e645b;
const foliageMid = 0x3b7b6f;
const foliageLight = 0x82b596;
const timberDark = 0x986447;
const timberLight = 0xd19867;
const lawn = 0x2b4a41;
const lawnDark = 0x243f39;

function drawPaver(
  graphics: Phaser.GameObjects.Graphics,
  area: { x: number; y: number; width: number; height: number },
  horizontal: boolean,
) {
  const { x, y, width, height } = area;
  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics.fillStyle(curb).fillRect(x + 1, y + 1, width - 2, height - 2);
  graphics.fillStyle(paver).fillRect(x + 2, y + 2, width - 4, height - 4);
  graphics.fillStyle(lip, 0.35).fillRect(x + 2, y + 2, width - 4, 1);
  graphics.fillStyle(seam, 0.5);
  if (horizontal) {
    for (let px = x + 9; px < x + width - 4; px += 10) {
      graphics.fillRect(px, y + 2, 1, height - 4);
    }
  } else {
    for (let py = y + 9; py < y + height - 4; py += 10) {
      graphics.fillRect(x + 2, py, width - 4, 1);
    }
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

function drawLamp(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  accent: number,
) {
  graphics.fillStyle(ink).fillRect(x - 1, y - 11, 2, 11);
  graphics.fillStyle(curb).fillRect(x - 1, y - 11, 1, 11);
  graphics.fillStyle(accent).fillRect(x - 2, y - 13, 5, 2);
  graphics.fillStyle(accent, 0.16).fillRect(x - 4, y - 16, 9, 4);
}

function drawBench(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
) {
  graphics.fillStyle(ink).fillRect(x - 10, y - 2, 20, 11);
  graphics.fillStyle(curb).fillRect(x - 9, y - 1, 18, 2);
  graphics.fillStyle(timberDark).fillRect(x - 8, y + 1, 16, 5);
  graphics.fillStyle(timberLight).fillRect(x - 7, y + 2, 14, 3);
}

function drawStall(
  graphics: Phaser.GameObjects.Graphics,
  stall: { x: number; y: number; label: string; accent: number },
) {
  const { x, y, label, accent } = stall;
  graphics.fillStyle(ink).fillRect(x, y, fairStallWidth, fairStallHeight);
  graphics
    .fillStyle(0x2c3f49)
    .fillRect(x + 1, y + 1, fairStallWidth - 2, fairStallHeight - 2);
  // Striped awning over the counter.
  graphics.fillStyle(accent).fillRect(x + 1, y + 1, fairStallWidth - 2, 4);
  for (let sx = x + 2; sx < x + fairStallWidth - 2; sx += 5) {
    graphics.fillStyle(ink, 0.55).fillRect(sx, y + 2, 2, 2);
  }
  graphics.fillStyle(0x1b2b33).fillRect(x + 3, y + 7, fairStallWidth - 6, 6);
  graphics.fillStyle(cream);
  for (const pixel of pixelLettering(label, 1)) {
    graphics.fillRect(x + 5 + pixel.x, y + 8 + pixel.y, pixel.size, pixel.size);
  }
}

/** Banner arch reading WORLD OF / SWARMEX over the gate apron. */
function drawArch(graphics: Phaser.GameObjects.Graphics) {
  const { board, posts, postTop, postHeight } = fairArch;
  for (const post of posts) {
    graphics.fillStyle(ink).fillRect(post - 1, postTop, 6, postHeight);
    graphics.fillStyle(curb).fillRect(post, postTop, 4, postHeight);
    graphics.fillStyle(mint, 0.6).fillRect(post, postTop, 4, 2);
    graphics.fillStyle(amber).fillRect(post, postTop + postHeight - 3, 4, 2);
  }
  graphics
    .fillStyle(ink)
    .fillRect(board.x - 2, board.y - 2, board.width + 4, board.height + 4);
  graphics
    .fillStyle(0x172530)
    .fillRect(board.x, board.y, board.width, board.height);
  graphics.fillStyle(mint).fillRect(board.x, board.y, board.width, 1);
  graphics
    .fillStyle(coral)
    .fillRect(board.x, board.y + board.height - 1, board.width, 1);
  graphics.fillStyle(cream);
  for (const pixel of pixelLettering("WORLD OF", 1)) {
    graphics.fillRect(
      board.x + 5 + pixel.x,
      board.y + 4 + pixel.y,
      pixel.size,
      pixel.size,
    );
  }
  graphics.fillStyle(amber);
  for (const pixel of pixelLettering("SWARMEX", 1)) {
    graphics.fillRect(
      board.x + 6 + pixel.x,
      board.y + 11 + pixel.y,
      pixel.size,
      pixel.size,
    );
  }
  // Pennants on top of the arch.
  for (let index = 0; index < 5; index++) {
    const px = board.x + 4 + index * 9;
    graphics.fillStyle(index % 2 === 0 ? mint : coral);
    graphics.fillTriangle(
      px,
      board.y - 2,
      px + 5,
      board.y - 2,
      px + 2,
      board.y - 7,
    );
  }
}

function drawFairGround(graphics: Phaser.GameObjects.Graphics) {
  for (const area of [fairLawnMain, fairLawnWest]) drawLawn(graphics, area);
}

function drawLawn(
  graphics: Phaser.GameObjects.Graphics,
  area: { x: number; y: number; width: number; height: number },
) {
  const { x, y, width, height } = area;
  graphics.fillStyle(ink).fillRect(x - 1, y - 1, width + 2, height + 2);
  graphics.fillStyle(lawn).fillRect(x, y, width, height);
  // Mown stripes so the fairground reads as parkland, not empty canvas.
  for (let py = y + 4; py < y + height - 2; py += 12) {
    graphics.fillStyle(lawnDark, 0.55).fillRect(x + 2, py, width - 4, 5);
  }
  graphics.fillStyle(foliageDark, 0.7);
  for (let px = x + 6; px < x + width - 6; px += 16) {
    graphics.fillRect(px, y + height - 4, 9, 2);
  }
}

/** Draws World of SWARMEX: ground, paving, arch, stalls, and ride statics. */
export function drawFair(scene: Phaser.Scene) {
  const ground = scene.add.graphics().setDepth(0);
  drawFairGround(ground);
  for (const area of fairWalkAreas) {
    const horizontal = area.width >= area.height;
    drawPaver(ground, area, horizontal);
  }
  // Gate apron and wheel apron are paved squares, not strips.
  drawPaver(ground, fairGateApron, true);
  drawPaver(ground, fairWheelApron, true);
  drawPaver(ground, fairCarouselApron, true);
  drawPaver(ground, fairCrossWalk, true);
  drawPaver(ground, fairSpokeWest, false);
  drawPaver(ground, fairSpokeMid, false);
  drawPaver(ground, fairSpokeEast, false);
  drawPaver(ground, fairUpperWalk, true);
  drawPaver(ground, fairMidway, true);

  const details = scene.add.graphics().setDepth(1);
  drawArch(details);
  for (const stall of fairStalls) drawStall(details, stall);
  for (const lamp of fairLamps) drawLamp(details, lamp.x, lamp.y, amber);
  for (const bench of fairBenches) drawBench(details, bench.x, bench.y);
  for (const tree of fairTrees) drawTree(details, tree.x, tree.y, tree.variant);
  drawRidesStatic(details);
}

/** Animated ride parts, drawn with the ambient traffic and pedestrians. */
export function drawFairMotion(
  graphics: Phaser.GameObjects.Graphics,
  elapsedMs: number,
) {
  drawRidesMotion(graphics, elapsedMs);
}
