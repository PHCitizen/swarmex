import type Phaser from "phaser";
import {
  type Area,
  buildingBounds,
  constructionSites,
  councilChairs,
  councilTable,
  doors,
  frontdeskBounds,
  frontdeskTables,
  rooms,
  troughs,
  vault,
} from "./building";
import { pixelLettering } from "./pixel-lettering";

const ink = 0x101d2a;
const steel = 0x52697b;
const lip = 0x95adb6;
const mint = 0x74ead8;
const amber = 0xffbf53;

export function drawFloorApproach(scene: Phaser.Scene) {
  // The main building's driveway uses the same materials as the News District
  // avenue: dark asphalt, steel curbs, and a dashed center line. It runs
  // vertically and opens into the avenue at the mailbox.
  const approach = scene.add.graphics().setDepth(-1);
  const roadX = 349;
  const roadWidth = 44;
  const curb = 3;
  const centerX = roadX + roadWidth / 2 - 1;
  // The avenue's asphalt band, where the driveway mouth must stay open.
  const avenueTop = 100;
  const avenueBottom = 132;

  return ({ x, y, height }: Area) => {
    // Extend past the visible area so panning never exposes a road end.
    const top = y - 8;
    const bottom = y + height + 8;
    approach.clear();

    approach.fillStyle(0x22323a).fillRect(roadX, top, roadWidth, bottom - top);
    approach.fillStyle(0x516a72).fillRect(roadX, top, curb, bottom - top);
    approach.fillRect(roadX + roadWidth - curb, top, curb, bottom - top);
    // Open the east curb where the avenue meets the driveway.
    approach
      .fillStyle(0x22323a)
      .fillRect(
        roadX + roadWidth - curb,
        avenueTop,
        curb,
        avenueBottom - avenueTop,
      );

    // Dashed center line, paused across the junction so the T reads cleanly.
    approach.fillStyle(0xd9d3a6, 0.55);
    const first = Math.floor((top - 8) / 18) * 18 + 8;
    for (let dash = first; dash < bottom; dash += 18) {
      if (dash >= avenueTop - 8 && dash < avenueBottom) continue;
      approach.fillRect(centerX, dash, 2, 8);
    }

    // The dashed line above the building runs from the left edge to the road.
    const start = 342 + Math.floor((x - 342) / 12) * 12;
    approach.fillStyle(steel);
    for (let dash = start; dash <= 342; dash += 12)
      approach.fillRect(dash, 8, 6, 1);
  };
}

export function drawFloor(scene: Phaser.Scene) {
  const art = scene.add.graphics();
  const labels = scene.add.graphics();
  const rect = (x: number, y: number, w: number, h: number, color: number) =>
    art.fillStyle(color).fillRect(x, y, w, h);
  const disc = (x: number, y: number, r: number, color: number) =>
    art.fillStyle(color).fillCircle(x, y, r);
  const tri = (
    x: number,
    y: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    color: number,
  ) => art.fillStyle(color).fillTriangle(x, y, x2, y2, x3, y3);
  function lettering(
    x: number,
    y: number,
    value: string,
    size: number,
    color = 0xd4e8eb,
  ) {
    labels.fillStyle(color).beginPath();
    for (const pixel of pixelLettering(value, size >= 8 ? 1.5 : 1)) {
      const left = x + pixel.x;
      const top = y + pixel.y;
      labels
        .moveTo(left, top)
        .lineTo(left + pixel.size, top)
        .lineTo(left + pixel.size, top + pixel.size)
        .lineTo(left, top + pixel.size)
        .closePath();
    }
    labels.fillPath();
  }
  // Recessed deck plates share the same scale in the halls and rooms.
  function deck(x: number, y: number, w: number, h: number, color: number) {
    rect(x, y, w, h, ink);
    for (let j = 0; j < h; j += 14)
      for (let i = 0; i < w; i += 23) {
        rect(x + i, y + j, Math.min(22, w - i), Math.min(13, h - j), color);
        if (i + 3 < w && j + 3 < h) rect(x + i + 2, y + j + 2, 1, 1, steel);
      }
  }
  function bay(x: number, y: number, w: number, h: number, color: number) {
    rect(x, y, w, h, ink);
    rect(x + 1, y + 1, w - 2, h - 3, steel);
    rect(x + 2, y + 1, w - 4, 1, lip);
    deck(x + 4, y + 6, w - 8, h - 10, color);
    rect(x + 8, y + 3, 17, 1, mint);
    rect(x + w - 25, y + 3, 13, 1, mint);
  }
  function vent(x: number, y: number, w: number) {
    rect(x, y, w, 7, ink);
    rect(x + 1, y, w - 2, 1, lip);
    for (let i = 3; i < w - 2; i += 3) rect(x + i, y + 2, 1, 4, steel);
  }
  function portal(x: number, top: number, bottom: number) {
    rect(x - 2, top, 8, bottom - top, 0x344957);
    rect(x + 1, top, 1, bottom - top, lip);
    for (const y of [top, bottom - 4]) {
      rect(x - 4, y, 12, 5, ink);
      rect(x - 3, y, 10, 3, steel);
      rect(x - 2, y, 4, 1, mint);
    }
  }
  const drawBay = ({ x, y, width, height }: Area, color: number) =>
    bay(x, y, width, height, color);

  drawBay(buildingBounds, 0x435a66);
  drawBay(rooms.council, 0x354b60);
  drawBay(rooms.treasury, 0x314f55);
  for (const door of Object.values(doors))
    portal(door.x, door.top, door.bottom);
  rect(337, 105, 26, 24, ink);
  rect(339, 108, 22, 18, steel);
  for (let x = 342; x < 361; x += 4) rect(x, 109, 1, 16, lip);
  portal(336, 104, 129);
  vent(166, 24, 27);
  vent(295, 137, 31);
  // Paired conduits along the service spine.
  for (const x of [168, 172]) {
    rect(x, 40, 2, 58, ink);
    rect(x, 40, 1, 58, lip);
  }
  for (const y of [43, 65, 91]) rect(166, y, 10, 3, steel);

  function drawCouncil() {
    rect(25, 26, 128, 14, ink);
    lettering(29, 28, "01  /  COUNCIL", 8);
    vent(126, 29, 21);
    for (const { x, y } of councilChairs) {
      rect(x - 7, y - 6, 14, 14, ink);
      rect(x - 5, y - 5, 10, 9, steel);
      rect(x - 5, y + 4, 10, 2, mint);
    }
    councilTable.forEach(({ x, y, radius }, i) => {
      disc(x, y, radius, i === 0 ? ink : lip);
    });
    const { x, y } = councilTable[1];
    disc(x, y, 22, 0x233848);
    disc(x, y, 18, 0x43898e);
    disc(x, y, 17, 0x193744);
    // Orbital projection inset in the conference table.
    art
      .lineStyle(1, 0x68bebd)
      .strokeEllipse(x, y, 26, 10)
      .strokeEllipse(x, y, 11, 23);
    disc(x, y, 5, 0x6ad7c4);
    disc(x + 12, y - 2, 2, amber);
  }
  drawCouncil();

  function drawTreasury() {
    rect(25, 164, 128, 13, ink);
    lettering(29, 166, "02  /  TREASURY", 8);
    vent(125, 167, 22);
    drawVault();
    const coinColors = { BTC: 0xffbf50, ETH: 0xa8adff, HBAR: 0x79dec8 };
    for (const ticker of ["BTC", "ETH", "HBAR"] as const) {
      const { x, y } = frontdeskTables[ticker];
      const desk = frontdeskBounds(frontdeskTables[ticker]);
      rect(desk.x, desk.y, desk.width, desk.height, ink);
      rect(x - 10, y - 14, 20, 15, steel);
      rect(x - 9, y - 14, 18, 1, lip);
      rect(x - 8, y - 12, 16, 6, ink);
      lettering(x - 6, y - 12, ticker, 5);
      for (const dx of [-4, 3]) {
        disc(x + dx, y - 2, 3, 0x574335);
        disc(x + dx, y - 4, 3, coinColors[ticker]);
        rect(x + dx - 1, y - 5, 2, 1, 0xf9f4d9);
      }
    }
  }
  drawTreasury();

  function drawVault() {
    const { x, y, width, height } = vault;
    rect(x, y, width, height, ink);
    rect(x + 2, y + 2, width - 4, height - 4, steel);
    rect(x + 5, y + 6, width - 14, height - 12, 0x263643);
    lettering(x + 7, y + 8, "VAULT", 6);
    for (const shelf of [y + 24, y + 39, y + 54]) {
      rect(x + 6, shelf + 1, 23, 3, ink);
    }
    // The wheel and locking bolts sit on the east bulkhead.
    const door = x + width - 9;
    rect(door, y + 19, 10, 30, ink);
    rect(door + 1, y + 21, 8, 26, lip);
    rect(door + 2, y + 23, 6, 22, steel);
    for (const bolt of [y + 24, y + 42]) rect(door - 1, bolt, 7, 2, 0x283745);
    disc(door + 5, y + 34, 6, ink);
    disc(door + 5, y + 34, 4, amber);
    disc(door + 5, y + 34, 2, steel);
    rect(door + 3, y + 14, 4, 2, 0xf47b68);
  }

  function worksBay(area: Area, id: string) {
    const { x, y, width, height } = area;
    drawBay(area, 0x30404d);
    const placardWidth = 106;
    const placardHeight = 35;
    const px = x + Math.floor((width - placardWidth) / 2);
    const py = y + Math.floor((height - placardHeight) / 2);
    // Bolted enamel placard: hazard band, hard-hat pictogram and access notice.
    rect(px + 1, py + 2, placardWidth, placardHeight + 1, ink);
    rect(px, py, placardWidth, placardHeight, lip);
    rect(px + 2, py + 2, placardWidth - 4, placardHeight - 4, 0x202c37);
    for (let offset = 3; offset < placardWidth - 7; offset += 8) {
      rect(px + offset, py + 2, 5, 2, amber);
      rect(px + offset + 2, py + 4, 5, 2, amber);
    }
    tri(px + 16, py + 9, px + 5, py + 29, px + 27, py + 29, amber);
    disc(px + 16, py + 23, 4, ink);
    rect(px + 10, py + 24, 12, 2, ink);
    lettering(px + 31, py + 9, "CONSTRUCTION", 8, 0xffcf76);
    lettering(px + 31, py + 21, `SITE ${id} / NO ENTRY`, 6);
    vent(x + width - 32, y + height - 13, 24);
  }
  constructionSites.forEach((area, i) => {
    worksBay(area, `0${i + 1}`);
  });

  // Staged materials below the second site's permit board.
  for (const x of [214, 232]) {
    rect(x, 234, 17, 15, ink);
    rect(x + 1, 235, 15, 10, 0x986447);
    rect(x + 1, 235, 15, 2, 0xd19867);
    for (const dx of [3, 12]) rect(x + dx, 235, 2, 12, steel);
  }
  for (const x of [265, 277]) {
    tri(x, 236, x - 4, 247, x + 4, 247, 0xe88446);
    rect(x - 2, 242, 4, 2, 0xfce3ac);
    rect(x - 5, 247, 10, 2, ink);
  }

  // Hydroponic troughs soften the junction between the public rooms.
  for (const { x, y, width, height } of troughs) {
    rect(x, y, width, height - 1, ink);
    rect(x + 1, y + height - 3, width - 2, 3, lip);
    for (const dx of [5, 13, 21]) {
      tri(x + dx, 147, x + dx - 3, 139, x + dx + 4, 145, 0x40877b);
      tri(x + dx, 147, x + dx + 6, 138, x + dx + 5, 146, 0x82b596);
    }
  }
}
