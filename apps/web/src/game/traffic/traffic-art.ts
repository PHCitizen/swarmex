import type Phaser from "phaser";
import type { CarState } from "./car";

// Cars are drawn from two small stencils and mirrored for the four travel
// directions, which keeps the miniature city's pixel scale and avoids a sheet
// of near-identical sprites.
const pixelSize = 2;

const horizontalRows = [
  "..KKKKKKK..",
  ".KWWWWWWWK.",
  "KBBBBBBBBBK",
  "KBBBBBBBBLK",
  ".KKBBBBBKK.",
];

const verticalRows = [
  "..KK..",
  ".KWWK.",
  ".KWWK.",
  "KBBBBK",
  "KBBBBK",
  "KBBBBK",
  "KBBBBK",
  "KBBBBK",
  ".KBBK.",
  ".KLBK.",
  "..KK..",
];

const ink = 0x101d2a;
const tyre = 0x1b2b33;

function horizontalOverlay(
  graphics: Phaser.GameObjects.Graphics,
  car: CarState,
  left: number,
  top: number,
) {
  const { kind, body, roof } = car.appearance;
  if (kind === "taxi") {
    graphics.fillStyle(0xffbf53).fillRect(left + 16, top + 2, 10, 4);
    graphics.fillStyle(ink).fillRect(left + 20, top + 3, 2, 2);
    return;
  }
  if (kind === "truck") {
    graphics.fillStyle(ink).fillRect(left + 3, top + 5, 15, 13);
    graphics.fillStyle(roof).fillRect(left + 4, top + 6, 13, 11);
    graphics.fillStyle(body).fillRect(left + 6, top + 8, 9, 2);
    graphics.fillStyle(body).fillRect(left + 6, top + 12, 9, 2);
    return;
  }
  if (kind === "van") {
    graphics.fillStyle(ink).fillRect(left + 4, top + 5, 13, 12);
    graphics.fillStyle(roof).fillRect(left + 5, top + 6, 11, 10);
    graphics.fillStyle(0x556a78).fillRect(left + 6, top + 7, 9, 2);
  }
}

function verticalOverlay(
  graphics: Phaser.GameObjects.Graphics,
  car: CarState,
  left: number,
  top: number,
) {
  const { kind, body, roof } = car.appearance;
  if (kind === "taxi") {
    graphics.fillStyle(0xffbf53).fillRect(left + 5, top + 16, 4, 10);
    graphics.fillStyle(ink).fillRect(left + 6, top + 20, 2, 2);
    return;
  }
  if (kind === "truck") {
    graphics.fillStyle(ink).fillRect(left + 2, top + 4, 13, 15);
    graphics.fillStyle(roof).fillRect(left + 3, top + 5, 11, 13);
    graphics.fillStyle(body).fillRect(left + 5, top + 7, 2, 9);
    graphics.fillStyle(body).fillRect(left + 9, top + 7, 2, 9);
    return;
  }
  if (kind === "van") {
    graphics.fillStyle(ink).fillRect(left + 2, top + 5, 12, 13);
    graphics.fillStyle(roof).fillRect(left + 3, top + 6, 10, 11);
    graphics.fillStyle(0x556a78).fillRect(left + 4, top + 7, 2, 9);
  }
}

/** Draws one ambient car, ground-anchored like every other city sprite. */
export function drawCar(graphics: Phaser.GameObjects.Graphics, car: CarState) {
  if (car.alpha <= 0.02) return;
  const { appearance, heading, position, alpha } = car;
  const horizontal = Math.abs(heading.x) >= Math.abs(heading.y);
  const rows = horizontal ? horizontalRows : verticalRows;
  const width = rows[0].length * pixelSize;
  const height = rows.length * pixelSize;
  const left = Math.round(position.x) - width / 2;
  const top = Math.round(position.y) - height / 2;
  const flip = horizontal ? heading.x < 0 : heading.y < 0;
  const palette: Record<string, number> = {
    B: appearance.body,
    W: appearance.roof,
    K: ink,
    L: 0xfff2cf,
  };

  graphics
    .fillStyle(0x0a1215, 0.32 * alpha)
    .fillEllipse(position.x, position.y + 5, width + 4, height * 0.6);

  rows.forEach((row, rowIndex) => {
    for (let column = 0; column < row.length; column++) {
      const character = row[column];
      const color = palette[character];
      if (color === undefined) continue;
      const drawColumn = flip ? row.length - 1 - column : column;
      graphics
        .fillStyle(color, alpha)
        .fillRect(
          left + drawColumn * pixelSize,
          top + rowIndex * pixelSize,
          pixelSize,
          pixelSize,
        );
    }
  });

  if (horizontal) horizontalOverlay(graphics, car, left, top);
  else verticalOverlay(graphics, car, left, top);

  // Wheels read as dark blocks below the sill on the vertical stencil; the
  // horizontal stencil carries them in its last row.
  if (!horizontal) {
    graphics.fillStyle(tyre, alpha);
    graphics.fillRect(left + 10, top + 4, 2, 4);
    graphics.fillRect(left + 10, top + height - 8, 2, 4);
  }
}

export function drawTraffic(
  graphics: Phaser.GameObjects.Graphics,
  cars: readonly CarState[],
) {
  for (const car of cars) drawCar(graphics, car);
}
