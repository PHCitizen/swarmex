import type Phaser from "phaser";
import { pixelLettering } from "./pixel-lettering";
import {
  crossings,
  type DirectionSign,
  directionSigns,
  sidewalkBenches,
  sidewalkSegments,
  sidewalkTrees,
  signBoardArea,
  signPostHeight,
  streetLights,
} from "./sidewalks";

const ink = 0x101d2a;
const curb = 0x516a72;
const lip = 0x95adb6;
const paver = 0x3a4f5d;
const seam = 0x2a3f4a;
const dash = 0xd9d3a6;
const foliageDark = 0x2e645b;
const foliageMid = 0x3b7b6f;
const foliageLight = 0x82b596;
const trunk = 0x8c5a3c;
const timberDark = 0x986447;
const timberLight = 0xd19867;

function drawSidewalkSegment(
  graphics: Phaser.GameObjects.Graphics,
  area: { x: number; y: number; width: number; height: number },
  orientation: "horizontal" | "vertical",
) {
  const { x, y, width, height } = area;
  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics.fillStyle(curb).fillRect(x + 1, y + 1, width - 2, height - 2);
  graphics.fillStyle(paver).fillRect(x + 2, y + 2, width - 4, height - 4);
  graphics.fillStyle(lip, 0.45).fillRect(x + 2, y + 2, width - 4, 1);

  graphics.fillStyle(seam, 0.5);
  if (orientation === "horizontal") {
    for (let px = x + 8; px < x + width - 4; px += 10) {
      graphics.fillRect(px, y + 2, 1, Math.max(1, height - 4));
    }
    graphics.fillRect(x + 2, y + Math.floor(height / 2), width - 4, 1);
  } else {
    for (let py = y + 8; py < y + height - 4; py += 10) {
      graphics.fillRect(x + 2, py, Math.max(1, width - 4), 1);
    }
    graphics.fillRect(x + Math.floor(width / 2), y + 2, 1, height - 4);
  }
}

function drawCrosswalk(
  graphics: Phaser.GameObjects.Graphics,
  area: { x: number; y: number; width: number; height: number },
  walk: "north-south" | "east-west",
) {
  graphics.fillStyle(dash, 0.5);
  if (walk === "north-south") {
    for (let y = area.y + 1; y < area.y + area.height; y += 4) {
      graphics.fillRect(area.x, y, area.width, 2);
    }
  } else {
    for (let x = area.x + 2; x < area.x + area.width; x += 4) {
      graphics.fillRect(x, area.y, 2, area.height);
    }
  }
}

function drawBench(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  facing: "north" | "south" | "east" | "west",
) {
  if (facing === "east" || facing === "west") {
    graphics.fillStyle(ink).fillRect(x - 2, y - 10, 11, 20);
    graphics.fillStyle(0x52697b).fillRect(x - 1, y - 9, 2, 18);
    graphics.fillStyle(timberDark).fillRect(x + 1, y - 8, 5, 16);
    graphics.fillStyle(timberLight).fillRect(x + 2, y - 7, 3, 14);
    return;
  }
  graphics.fillStyle(ink).fillRect(x - 10, y - 2, 20, 11);
  graphics.fillStyle(0x52697b).fillRect(x - 9, y - 1, 18, 2);
  graphics.fillStyle(0x52697b).fillRect(x - 9, y + 6, 18, 2);
  graphics.fillStyle(lip).fillRect(x - 8, y - 1, 16, 1);
  graphics.fillStyle(timberDark).fillRect(x - 8, y + 1, 16, 5);
  graphics.fillStyle(timberLight).fillRect(x - 7, y + 2, 14, 3);
  graphics.fillStyle(ink).fillRect(x - 4, y + 1, 1, 5);
  graphics.fillStyle(ink).fillRect(x + 4, y + 1, 1, 5);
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
  graphics.fillStyle(trunk).fillRect(x - 1, y - 2, 3, 6);
  graphics.fillStyle(foliageDark).fillRect(x - 6, y - 9, 12, 8);
  graphics.fillStyle(foliageMid).fillRect(x - 8, y - 7, 16, 4);
  graphics.fillStyle(foliageLight).fillRect(x - 4 + variant * 2, y - 10, 7, 4);
  graphics.fillStyle(foliageMid).fillRect(x - 2, y - 12, 6, 3);
}

function drawStreetLight(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  accent: number,
) {
  graphics.fillStyle(ink).fillRect(x - 1, y - 12, 2, 12);
  graphics.fillStyle(0x52697b).fillRect(x - 1, y - 12, 1, 12);
  graphics.fillStyle(ink).fillRect(x - 2, y - 14, 5, 3);
  graphics.fillStyle(accent).fillRect(x - 1, y - 13, 3, 1);
  graphics.fillStyle(accent, 0.18).fillRect(x - 4, y - 16, 9, 3);
}

function drawDirectionSign(
  graphics: Phaser.GameObjects.Graphics,
  sign: DirectionSign,
) {
  const { x, lines, post } = sign;
  const board = signBoardArea(sign);
  const postX = x + 3;
  const postTop =
    post === "below" ? board.y + board.height : board.y - signPostHeight;

  // Post first, so the board reads as mounted on top of it.
  graphics.fillStyle(ink).fillRect(postX, postTop, 2, signPostHeight);
  graphics.fillStyle(0x52697b).fillRect(postX, postTop, 1, signPostHeight);

  graphics
    .fillStyle(ink)
    .fillRect(board.x - 1, board.y - 1, board.width + 2, board.height + 2);
  graphics
    .fillStyle(0x1c2d33)
    .fillRect(board.x, board.y, board.width, board.height);
  graphics.fillStyle(0x74ead8).fillRect(board.x, board.y, board.width, 1);
  graphics.fillStyle(dash);
  lines.forEach((line, index) => {
    for (const pixel of pixelLettering(line, 1)) {
      graphics.fillRect(
        board.x + 3 + pixel.x,
        board.y + 4 + index * 7 + pixel.y,
        pixel.size,
        pixel.size,
      );
    }
  });
}

/**
 * Paints the visible pedestrian network: sidewalk slabs with curbs, zebra
 * crossings, and the street furniture that sells them as real paths.
 */
export function drawCitySidewalks(scene: Phaser.Scene) {
  const ground = scene.add.graphics().setDepth(0);
  for (const segment of sidewalkSegments) {
    drawSidewalkSegment(ground, segment.area, segment.orientation);
  }
  for (const crossing of crossings) {
    drawCrosswalk(ground, crossing.area, crossing.walk);
  }

  const details = scene.add.graphics().setDepth(1);
  for (const bench of sidewalkBenches) {
    drawBench(details, bench.x, bench.y, bench.facing);
  }
  for (const light of streetLights) {
    drawStreetLight(details, light.x, light.y, light.accent);
  }
  for (const tree of sidewalkTrees) {
    drawTree(details, tree.x, tree.y, tree.variant);
  }
  for (const sign of directionSigns) {
    drawDirectionSign(details, sign);
  }
}
