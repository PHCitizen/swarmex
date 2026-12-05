import type Phaser from "phaser";
import type { PlacedFillerArea } from "../filler-layout";
import { drawFillerEnclosure, fillerColors } from "./primitives";

function drawDispatchBooth(
  graphics: Phaser.GameObjects.Graphics,
  boothX: number,
  boothY: number,
) {
  const { ink, steel, lip, mint, amber } = fillerColors;
  const boothWidth = 54;
  const boothHeight = 25;

  graphics
    .fillStyle(ink)
    .fillRect(boothX + 2, boothY + 2, boothWidth, boothHeight);
  graphics.fillStyle(ink).fillRect(boothX, boothY, boothWidth, boothHeight);
  graphics
    .fillStyle(steel)
    .fillRect(boothX + 1, boothY + 1, boothWidth - 2, boothHeight - 2);
  graphics
    .fillStyle(0x2a3f4a)
    .fillRect(boothX + 3, boothY + 3, boothWidth - 6, boothHeight - 7);
  graphics.fillStyle(lip).fillRect(boothX + 3, boothY + 3, boothWidth - 6, 1);

  // Roof louver and comms antenna.
  graphics.fillStyle(ink).fillRect(boothX + 7, boothY + 7, 16, 8);
  for (let i = 0; i < 14; i += 3) {
    graphics.fillStyle(steel).fillRect(boothX + 8 + i, boothY + 9, 1, 4);
  }
  graphics.fillStyle(ink).fillRect(boothX + 43, boothY + 6, 2, 7);
  graphics.fillStyle(mint).fillRect(boothX + 43, boothY + 5, 2, 2);

  // South-facing dispatch counter window and status light.
  graphics.fillStyle(ink).fillRect(boothX + 5, boothY + 19, 32, 5);
  graphics.fillStyle(mint).fillRect(boothX + 7, boothY + 20, 28, 2);
  graphics.fillStyle(amber).fillRect(boothX + 40, boothY + 20, 8, 3);
}

function drawParkedCourierVan(
  graphics: Phaser.GameObjects.Graphics,
  vanX: number,
  vanY: number,
  accent: number,
) {
  const { ink, steel, lip } = fillerColors;

  graphics.fillStyle(0x0a1215, 0.5).fillRect(vanX + 1, vanY + 2, 18, 25);
  // Tires
  graphics.fillStyle(0x0d1a21).fillRect(vanX - 1, vanY + 4, 2, 5);
  graphics.fillRect(vanX + 17, vanY + 4, 2, 5);
  graphics.fillRect(vanX - 1, vanY + 17, 2, 5);
  graphics.fillRect(vanX + 17, vanY + 17, 2, 5);

  // Chassis & cab
  graphics.fillStyle(ink).fillRect(vanX, vanY, 18, 25);
  graphics.fillStyle(steel).fillRect(vanX + 1, vanY + 1, 16, 23);
  graphics.fillStyle(0x2f4856).fillRect(vanX + 2, vanY + 2, 14, 15);
  graphics.fillStyle(lip).fillRect(vanX + 3, vanY + 2, 12, 1);

  // Accent stripe and cargo roof rack
  graphics.fillStyle(accent).fillRect(vanX + 3, vanY + 6, 12, 2);
  graphics.fillStyle(ink).fillRect(vanX + 4, vanY + 10, 10, 5);
  graphics.fillStyle(steel).fillRect(vanX + 5, vanY + 11, 8, 3);

  // Windshield & headlights facing south (backed into bay) or north (pull-out)
  graphics.fillStyle(0x162b38).fillRect(vanX + 3, vanY + 18, 12, 4);
  graphics.fillStyle(lip).fillRect(vanX + 4, vanY + 19, 4, 1);
  graphics.fillStyle(accent).fillRect(vanX + 2, vanY + 23, 3, 1);
  graphics.fillRect(vanX + 13, vanY + 23, 3, 1);
}

/** Draws the Courier Parking & Transit Lot filler amenity. */
export function drawCourierLot(
  graphics: Phaser.GameObjects.Graphics,
  placed: PlacedFillerArea,
) {
  drawFillerEnclosure(graphics, placed);

  const { x, y } = placed.area;
  const { ink, steel, mint, amber, asphalt, curb, dash } = fillerColors;

  // West parcel staging pad below the header plaque.
  graphics.fillStyle(ink).fillRect(x + 9, y + 24, 58, 12);
  graphics.fillStyle(0x1c2b33).fillRect(x + 10, y + 25, 56, 10);
  graphics.fillStyle(amber).fillRect(x + 12, y + 27, 3, 6);
  for (const crateX of [x + 19, x + 31, x + 46]) {
    graphics.fillStyle(ink).fillRect(crateX, y + 26, 9, 8);
    graphics.fillStyle(0x6b4d32).fillRect(crateX + 1, y + 27, 7, 6);
    graphics.fillStyle(0x8a6742).fillRect(crateX + 2, y + 28, 5, 2);
  }

  // Gate entry apron and central horizontal drive aisle.
  const apronX = placed.gateX - 10;
  graphics.fillStyle(curb).fillRect(apronX - 1, y + 5, 1, 33);
  graphics.fillStyle(curb).fillRect(apronX + 20, y + 5, 1, 33);
  graphics.fillStyle(asphalt).fillRect(apronX, y + 5, 20, 33);

  const aisleX = x + 10;
  const aisleY = y + 38;
  const aisleWidth = 152;
  const aisleHeight = 16;
  graphics.fillStyle(curb).fillRect(aisleX, aisleY - 1, apronX - aisleX, 1);
  graphics
    .fillStyle(curb)
    .fillRect(apronX + 20, aisleY - 1, aisleX + aisleWidth - (apronX + 20), 1);
  graphics.fillStyle(asphalt).fillRect(aisleX, aisleY, aisleWidth, aisleHeight);
  graphics.fillStyle(dash, 0.5).fillRect(placed.gateX, y + 11, 1, 5);
  graphics.fillRect(placed.gateX, y + 22, 1, 5);
  for (let dx = aisleX + 6; dx < aisleX + aisleWidth - 8; dx += 16) {
    graphics.fillRect(dx, aisleY + 8, 8, 1);
  }

  drawDispatchBooth(graphics, x + 104, y + 9);

  // Four painted parking bays with wheel stops and charging/fuel bollards.
  const bayWidth = 30;
  const bayGap = 8;
  const bayY = y + 55;
  const bayHeight = 41;

  for (let i = 0; i < 4; i++) {
    const bayX = x + 14 + i * (bayWidth + bayGap);
    graphics.fillStyle(asphalt).fillRect(bayX, bayY, bayWidth, bayHeight);

    // Painted stall lines
    graphics.fillStyle(dash, 0.75).fillRect(bayX, bayY, 1, bayHeight);
    graphics.fillRect(bayX + bayWidth - 1, bayY, 1, bayHeight);
    graphics.fillRect(bayX, bayY + bayHeight - 1, bayWidth, 1);

    // Empty bay center tick for visual clarity
    if (i % 2 === 1) {
      graphics.fillStyle(dash, 0.35).fillRect(bayX + 11, bayY + 14, 8, 2);
      graphics.fillRect(bayX + 14, bayY + 11, 2, 8);
    }

    // Wheel stop near rear of bay
    graphics.fillStyle(ink).fillRect(bayX + 6, bayY + 34, 18, 4);
    graphics.fillStyle(amber).fillRect(bayX + 6, bayY + 33, 18, 3);

    // Charging (mint) / fuel (amber) bollard at rear curb of each bay
    const bollardX = bayX + 12;
    const bollardY = y + 98;
    const bollardAccent = i % 2 === 0 ? mint : amber;
    graphics.fillStyle(0x1b3a54).fillRect(bollardX + 2, y + 96, 2, 2);
    graphics.fillStyle(ink).fillRect(bollardX, bollardY, 6, 7);
    graphics.fillStyle(steel).fillRect(bollardX + 1, bollardY + 1, 4, 5);
    graphics
      .fillStyle(bollardAccent)
      .fillRect(bollardX + 2, bollardY + 2, 2, 2);

    if (i === 0) {
      drawParkedCourierVan(graphics, bayX + 6, bayY + 5, mint);
    } else if (i === 2) {
      drawParkedCourierVan(graphics, bayX + 6, bayY + 5, amber);
    }
  }
}
