import type Phaser from "phaser";
import { avenue } from "../news/city-layout";
import {
  type Area,
  buildingBounds,
  buildingEntrance,
  constructionSite,
  councilChairs,
  councilTable,
  doors,
  frontdeskBounds,
  frontdeskTables,
  newsReaderOffice,
  rooms,
  swapMachine,
  swapSeats,
  swapStation,
  swapStationDoor,
  troughs,
  vault,
} from "./building";
import { coinParkRoad } from "./coin-park";
import { drawCouncilProjection } from "./council-projection-art";
import { pixelLettering } from "./pixel-lettering";
import { drawTokenLogo } from "./token-logos";
import { initialViewBounds, swapStationVisible } from "./world-layout";

const ink = 0x101d2a;
const steel = 0x52697b;
const lip = 0x95adb6;
const mint = 0x74ead8;
const amber = 0xffbf53;

export function drawFloorApproach(scene: Phaser.Scene) {
  const approach = scene.add.graphics().setDepth(-1);
  const roadX = 349;
  const roadWidth = 44;
  const curb = 3;
  const centerX = roadX + roadWidth / 2 - 1;

  return ({ y, height }: Area) => {
    // The driveway fills the camera view, but it stops at the city border so no
    // road ever runs out of the map.
    const top = Math.max(initialViewBounds.y, y - 8);
    const bottom = Math.min(
      initialViewBounds.y + initialViewBounds.height,
      y + height + 8,
    );
    approach.clear();
    approach.fillStyle(0x22323a).fillRect(roadX, top, roadWidth, bottom - top);
    approach.fillStyle(0x516a72).fillRect(roadX, top, curb, bottom - top);
    approach.fillRect(roadX + roadWidth - curb, top, curb, bottom - top);
    approach
      .fillStyle(0x22323a)
      .fillRect(roadX + roadWidth - curb, avenue.y, curb, avenue.height);
    approach.fillStyle(0xd9d3a6, 0.55);
    const first = Math.floor((top - 8) / 18) * 18 + 8;
    for (let dash = first; dash < bottom; dash += 18) {
      if (dash >= avenue.y - 8 && dash < avenue.y + avenue.height) continue;
      if (
        dash >= coinParkRoad.y - 8 &&
        dash < coinParkRoad.y + coinParkRoad.height
      )
        continue;
      approach.fillRect(centerX, dash, 2, 8);
    }
  };
}

export function drawFloor(scene: Phaser.Scene) {
  // Keep the station above the News District's ground layer, below characters.
  const art = scene.add.graphics().setDepth(1);
  const labels = scene.add.graphics().setDepth(1);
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
  drawBay(rooms.newsReader, 0x3c4d61);
  for (const door of Object.values(doors))
    portal(door.x, door.top, door.bottom);
  rect(337, 105, 26, 24, ink);
  rect(339, 108, 22, 18, steel);
  for (let x = 342; x < 361; x += 4) rect(x, 109, 1, 16, lip);
  portal(buildingEntrance.x, buildingEntrance.top, buildingEntrance.bottom);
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
    for (const { x, y } of Object.values(councilChairs)) {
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
    drawCouncilProjection(scene, { x, y });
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
        drawTokenLogo(scene, ticker, x + dx, y - 4, 6);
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
  worksBay(constructionSite, "02");

  rect(206, 26, 125, 14, ink);
  lettering(211, 29, "03 / NEWS READER", 8);
  const { desk, bed } = newsReaderOffice;
  rect(desk.x, desk.y, desk.width, desk.height, ink);
  rect(desk.x + 1, desk.y + 1, desk.width - 2, desk.height - 3, steel);
  rect(desk.x + 13, desk.y - 4, 10, 9, ink);
  rect(desk.x + 14, desk.y - 3, 8, 6, mint);
  rect(desk.x + 9, desk.y + 6, 11, 2, lip);
  rect(bed.x, bed.y, bed.width, bed.height, ink);
  rect(bed.x + 2, bed.y + 2, bed.width - 4, bed.height - 4, lip);
  rect(bed.x + 3, bed.y + 3, 9, bed.height - 6, 0xdfebeb);
  rect(bed.x + 13, bed.y + 2, bed.width - 15, bed.height - 4, 0x5985ad);
  rect(bed.x + 13, bed.y + 2, 3, bed.height - 4, mint);

  // Restore the staged materials in the lower construction room.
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

  if (swapStationVisible) {
    // The open-air station is accessed through its road-facing entry.
    const station = swapStation;
    const sx = station.x;
    const sy = station.y;
    const sw = station.width;
    const sh = station.height;
    // Match Moonberry Post's layered plot surround and warm metal trim.
    rect(sx - 5, sy - 5, sw + 10, sh + 10, 0x263b41);
    rect(sx - 3, sy - 3, sw + 6, sh + 6, 0x1c2d33);
    rect(sx, sy, sw, sh, ink);
    rect(sx + 1, sy + 1, sw - 2, sh - 2, 0x4a4a3f);
    deck(sx + 3, sy + 3, sw - 6, sh - 6, 0x304751);
    rect(sx + 3, sy + 3, sw - 6, 1, 0xbcb492);
    rect(sx + 3, sy + sh - 4, sw - 6, 1, 0xbcb492);
    // Match the news outlets' small loading-bay door, facing the avenue.
    const door = swapStationDoor;
    rect(door.x, door.y, door.width, door.height, 0x0d1a21);
    rect(door.x + 1, door.y + 1, door.width - 2, 1, mint);
    rect(door.x + 2, door.y + 2, 2, 2, 0x0d1a21);
    rect(door.x + door.width - 4, door.y + 2, 2, 2, 0x0d1a21);
    const machine = swapMachine;
    const mx = machine.x;
    const my = machine.y;
    rect(mx + 3, my + 4, machine.width, machine.height, ink);
    rect(mx, my, machine.width, machine.height, steel);
    rect(mx + 2, my + 2, machine.width - 4, machine.height - 4, 0x24404a);
    rect(mx + 3, my + 3, machine.width - 6, 9, ink);
    lettering(
      mx + Math.floor((machine.width - 35) / 2),
      my + 5,
      "SAUCER",
      6,
      mint,
    );
    // Glowing exchange screen, input slot, and output tray.
    const screenWidth = machine.width - 18;
    const screenHeight = machine.height - 35;
    rect(mx + 6, my + 15, screenWidth, screenHeight, ink);
    rect(mx + 7, my + 16, screenWidth - 2, screenHeight - 2, 0x43898e);
    drawTokenLogo(
      scene,
      "SAUCE",
      mx + 6 + screenWidth / 2,
      my + 15 + screenHeight / 2,
      22,
    );
    disc(mx + machine.width - 7, my + 19, 2, mint);
    disc(mx + machine.width - 7, my + 27, 2, amber);
    rect(mx + 7, my + machine.height - 17, machine.width - 14, 3, ink);
    rect(mx + 7, my + machine.height - 9, machine.width - 14, 4, ink);
    rect(mx + 8, my + machine.height - 9, machine.width - 16, 1, lip);
    // Small canopy attached to the machine; no enclosing building shell.
    rect(mx - 4, my - 12, machine.width + 8, 8, ink);
    rect(mx - 3, my - 11, machine.width + 6, 5, steel);
    rect(mx - 3, my - 6, machine.width + 6, 2, mint);
    rect(mx - 2, my - 4, 2, 4, steel);
    rect(mx + machine.width, my - 4, 2, 4, steel);
    lettering(swapSeats[0].x - 8, swapSeats[0].y - 31, "WAIT", 6);
    for (const { x, y } of swapSeats) {
      rect(x - 8, y - 8, 16, 16, ink);
      rect(x - 6, y - 7, 12, 10, steel);
      rect(x - 6, y + 3, 12, 2, mint);
    }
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
