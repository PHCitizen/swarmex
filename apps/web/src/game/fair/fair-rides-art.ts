import type Phaser from "phaser";
import { pixelLettering } from "../building/pixel-lettering";
import { type Ride, rides } from "./fair-layout";

const ink = 0x101d2a;
const steel = 0x52697b;
const lip = 0x95adb6;
const paver = 0x3a4f5d;
const paverDark = 0x304553;
const mint = 0x74ead8;
const amber = 0xffbf53;
const coral = 0xf47b68;
const periwinkle = 0xa8adff;
const cream = 0xe9f5f2;
const foliageMid = 0x3b7b6f;

const wheel = rides.find((ride) => ride.id === "ferris-wheel") as Ride;
const carousel = rides.find((ride) => ride.id === "carousel") as Ride;
const tower = rides.find((ride) => ride.id === "drop-tower") as Ride;
const bumpers = rides.find((ride) => ride.id === "bumper-cars") as Ride;
const coaster = rides.find((ride) => ride.id === "coaster") as Ride;
const swings = rides.find((ride) => ride.id === "swings") as Ride;
const teaCups = rides.find((ride) => ride.id === "tea-cups") as Ride;
const whaleHunt = rides.find((ride) => ride.id === "whale-hunt") as Ride;
const karts = rides.find((ride) => ride.id === "go-karts") as Ride;

const gondolaColors = [mint, amber, coral, periwinkle, cream, 0x8ed1ff];

function drawPlaque(
  graphics: Phaser.GameObjects.Graphics,
  label: string,
  centerX: number,
  top: number,
  accent: number,
) {
  const width = label.length * 4 + 8;
  const x = centerX - Math.floor(width / 2);
  graphics.fillStyle(ink).fillRect(x, top, width, 11);
  graphics.fillStyle(0x172530).fillRect(x + 1, top + 1, width - 2, 9);
  graphics.fillStyle(accent).fillRect(x + 1, top + 1, width - 2, 1);
  graphics.fillStyle(cream);
  for (const pixel of pixelLettering(label, 1)) {
    graphics.fillRect(
      x + 4 + pixel.x,
      top + 4 + pixel.y,
      pixel.size,
      pixel.size,
    );
  }
}

/** Base, queueing pen, and entrance for the Token Wheel. */
function drawFerrisWheelStatic(graphics: Phaser.GameObjects.Graphics) {
  const { center, radius } = wheel;
  if (!center || !radius) return;
  const { x: cx, y: cy } = center;

  graphics
    .fillStyle(0x0a1215, 0.3)
    .fillEllipse(cx, cy + radius + 8, radius * 2, radius * 0.9);
  // A-frame legs, drawn as stepped diagonals in the house style.
  for (let step = 0; step <= 12; step++) {
    const t = step / 12;
    const spread = t * 32;
    const y = cy + radius * 0.86 - t * radius * 1.7;
    graphics.fillStyle(ink).fillRect(cx - spread - 3, y, 5, 6);
    graphics.fillStyle(ink).fillRect(cx + spread - 2, y, 5, 6);
    graphics.fillStyle(steel).fillRect(cx - spread - 2, y + 1, 3, 4);
    graphics.fillStyle(steel).fillRect(cx + spread - 1, y + 1, 3, 4);
  }
  // Boarding deck with a mint lip and a fence pen.
  graphics.fillStyle(ink).fillRect(cx - 26, cy + radius - 12, 52, 16);
  graphics.fillStyle(paverDark).fillRect(cx - 25, cy + radius - 11, 50, 14);
  graphics.fillStyle(mint, 0.6).fillRect(cx - 25, cy + radius - 11, 50, 1);
  for (let step = 0; step < 6; step++) {
    graphics
      .fillStyle(steel)
      .fillRect(cx - 24 + step * 9, cy + radius + 1, 2, 4);
  }
  // Rim, hub, and outer ring.
  graphics.fillStyle(ink).fillCircle(cx, cy, radius + 2);
  graphics.fillStyle(steel).fillCircle(cx, cy, radius);
  graphics.fillStyle(paver).fillCircle(cx, cy, radius - 2);
  graphics.fillStyle(lip, 0.5).fillCircle(cx, cy, radius - 6);
  graphics.fillStyle(paverDark).fillCircle(cx, cy, radius - 8);
  graphics.fillStyle(ink).fillCircle(cx, cy, 7);
  graphics.fillStyle(amber).fillCircle(cx, cy, 5);
  graphics.fillStyle(cream).fillCircle(cx - 1, cy - 1, 2);
}

/** Rotating gondolas and spokes, redrawn every frame. */
function drawFerrisWheelMotion(
  graphics: Phaser.GameObjects.Graphics,
  elapsedMs: number,
) {
  const { center, radius } = wheel;
  if (!center || !radius) return;
  const { x: cx, y: cy } = center;
  const turn = (elapsedMs / 9000) * Math.PI * 2;
  const spokes = 12;
  for (let index = 0; index < spokes; index++) {
    const angle = turn + (index / spokes) * Math.PI * 2;
    // Dotted spokes keep the pixel-art line diet without line primitives.
    for (let dot = 1; dot <= 8; dot++) {
      const r = (radius - 8) * (dot / 9);
      graphics
        .fillStyle(lip, 0.75)
        .fillRect(
          cx + Math.cos(angle) * r - 1,
          cy + Math.sin(angle) * r - 1,
          2,
          2,
        );
    }
    const gx = cx + Math.cos(angle) * radius;
    const gy = cy + Math.sin(angle) * radius;
    graphics
      .fillStyle(ink)
      .fillRect(Math.round(gx) - 4, Math.round(gy) - 3, 8, 7);
    graphics
      .fillStyle(gondolaColors[index % gondolaColors.length])
      .fillRect(Math.round(gx) - 3, Math.round(gy) - 2, 6, 5);
    graphics
      .fillStyle(cream, 0.85)
      .fillRect(Math.round(gx) - 2, Math.round(gy) - 1, 4, 1);
  }
}

function drawCarouselStatic(graphics: Phaser.GameObjects.Graphics) {
  const { center, radius } = carousel;
  if (!center || !radius) return;
  const { x: cx, y: cy } = center;
  graphics
    .fillStyle(0x0a1215, 0.32)
    .fillEllipse(cx, cy + 6, radius * 2, radius);
  graphics.fillStyle(ink).fillCircle(cx, cy, radius + 2);
  graphics.fillStyle(steel).fillCircle(cx, cy, radius);
  graphics.fillStyle(paverDark).fillCircle(cx, cy, radius - 2);
  graphics.fillStyle(coral).fillCircle(cx, cy, radius - 5);
  graphics.fillStyle(cream, 0.9).fillCircle(cx, cy, radius - 8);
  // Canopy wedges alternate mint and coral.
  for (let index = 0; index < 8; index++) {
    const angle = (index / 8) * Math.PI * 2;
    const wedgeX = cx + Math.cos(angle) * (radius - 12);
    const wedgeY = cy + Math.sin(angle) * (radius - 12);
    graphics
      .fillStyle(index % 2 === 0 ? mint : coral)
      .fillCircle(wedgeX, wedgeY, 4);
  }
  graphics.fillStyle(ink).fillCircle(cx, cy, 7);
  graphics.fillStyle(amber).fillCircle(cx, cy, 5);
  // Six horses on the deck ring.
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * Math.PI * 2 + 0.4;
    const hx = Math.round(cx + Math.cos(angle) * (radius - 16));
    const hy = Math.round(cy + Math.sin(angle) * (radius - 16));
    graphics.fillStyle(ink).fillRect(hx - 2, hy - 3, 5, 6);
    graphics
      .fillStyle(index % 2 === 0 ? cream : periwinkle)
      .fillRect(hx - 1, hy - 2, 3, 4);
  }
  // Entry step facing the apron.
  graphics.fillStyle(ink).fillRect(cx - 8, cy + radius - 2, 16, 5);
  graphics.fillStyle(mint).fillRect(cx - 7, cy + radius - 1, 14, 1);
}

function drawCarouselMotion(
  graphics: Phaser.GameObjects.Graphics,
  elapsedMs: number,
) {
  const { center, radius } = carousel;
  if (!center || !radius) return;
  const turn = (elapsedMs / 2600) * Math.PI * 2;
  for (let index = 0; index < 8; index++) {
    const angle = turn + (index / 8) * Math.PI * 2;
    graphics
      .fillStyle(cream, 0.9)
      .fillRect(
        center.x + Math.cos(angle) * (radius - 4) - 1,
        center.y + Math.sin(angle) * (radius - 4) - 1,
        2,
        2,
      );
  }
}

function drawDropTower(
  graphics: Phaser.GameObjects.Graphics,
  elapsedMs: number,
) {
  const { center } = tower;
  if (!center) return;
  const { x: cx, y: cy } = center;
  // Shaft rises from the pad towards the cross walk.
  graphics.fillStyle(ink).fillRect(cx - 4, cy - 50, 8, 40);
  graphics.fillStyle(steel).fillRect(cx - 3, cy - 49, 6, 38);
  graphics.fillStyle(lip).fillRect(cx - 2, cy - 49, 1, 38);
  // The carriage slides down the shaft on a slow loop.
  const cycle = (elapsedMs % 5200) / 5200;
  const drop = cycle < 0.6 ? cycle / 0.6 : 1 - (cycle - 0.6) / 0.4;
  const carriageY = Math.round(cy - 46 + drop * 34);
  graphics.fillStyle(ink).fillRect(cx - 9, carriageY, 18, 6);
  graphics.fillStyle(amber).fillRect(cx - 8, carriageY + 1, 16, 3);
  graphics.fillStyle(cream, 0.85).fillRect(cx - 8, carriageY + 1, 16, 1);
  // Base pad.
  graphics.fillStyle(ink).fillRect(cx - 13, cy - 2, 26, 16);
  graphics.fillStyle(paverDark).fillRect(cx - 12, cy - 1, 24, 14);
  graphics.fillStyle(amber, 0.5).fillRect(cx - 12, cy - 1, 24, 1);
  const beacon = Math.floor(elapsedMs / 420) % 2 === 0;
  graphics.fillStyle(beacon ? coral : ink).fillRect(cx - 1, cy - 53, 2, 3);
}

function drawBumpers(graphics: Phaser.GameObjects.Graphics, elapsedMs: number) {
  const { area } = bumpers;
  graphics.fillStyle(ink).fillRect(area.x, area.y, area.width, area.height);
  graphics
    .fillStyle(0x2b2f42)
    .fillRect(area.x + 2, area.y + 2, area.width - 4, area.height - 4);
  // Painted arena floor with a dashed centre line.
  graphics
    .fillStyle(0x3b3f58)
    .fillEllipse(
      area.x + area.width / 2,
      area.y + area.height / 2,
      area.width - 26,
      area.height - 16,
    );
  graphics.fillStyle(periwinkle, 0.35);
  for (let x = area.x + 12; x < area.x + area.width - 8; x += 12) {
    graphics.fillRect(x, area.y + area.height / 2 - 1, 5, 2);
  }
  // Barrier walls with hazard stripes.
  for (let x = area.x + 2; x < area.x + area.width - 2; x += 10) {
    graphics.fillStyle(amber).fillRect(x, area.y + 2, 5, 2);
    graphics.fillStyle(coral).fillRect(x, area.y + area.height - 4, 5, 2);
  }
  // Four dodgem cars drifting on offset circles.
  for (let index = 0; index < 4; index++) {
    const angle = (elapsedMs / (2400 + index * 320)) * Math.PI * 2 + index;
    const cx = area.x + area.width / 2 + Math.cos(angle) * (area.width / 3);
    const cy = area.y + area.height / 2 + Math.sin(angle) * (area.height / 4);
    graphics
      .fillStyle(ink)
      .fillRect(Math.round(cx) - 5, Math.round(cy) - 3, 10, 7);
    graphics
      .fillStyle(gondolaColors[(index + 1) % gondolaColors.length])
      .fillRect(Math.round(cx) - 4, Math.round(cy) - 2, 8, 5);
    graphics
      .fillStyle(cream, 0.8)
      .fillRect(Math.round(cx) - 3, Math.round(cy) - 1, 6, 1);
  }
}

const coasterCenter = { x: 492, y: -206 };
const coasterRadii = { x: 84, y: 40 };

function coasterPoint(angle: number) {
  return {
    x: coasterCenter.x + Math.cos(angle) * coasterRadii.x,
    y: coasterCenter.y + Math.sin(angle) * coasterRadii.y,
  };
}

function drawCoaster(graphics: Phaser.GameObjects.Graphics, elapsedMs: number) {
  const { area } = coaster;
  graphics.fillStyle(ink).fillRect(area.x, area.y, area.width, area.height);
  graphics
    .fillStyle(0x2f3a3d)
    .fillRect(area.x + 1, area.y + 1, area.width - 2, area.height - 2);
  // Track: rails, sleepers, and support legs around the loop.
  for (let step = 0; step < 90; step++) {
    const angle = (step / 90) * Math.PI * 2;
    const point = coasterPoint(angle);
    const inner = {
      x: coasterCenter.x + Math.cos(angle) * (coasterRadii.x - 7),
      y: coasterCenter.y + Math.sin(angle) * (coasterRadii.y - 7),
    };
    graphics
      .fillStyle(steel)
      .fillRect(Math.round(point.x) - 2, Math.round(point.y) - 2, 4, 4);
    graphics
      .fillStyle(0x6d8794)
      .fillRect(Math.round(inner.x) - 1, Math.round(inner.y) - 1, 2, 2);
    if (step % 12 === 0) {
      graphics
        .fillStyle(ink)
        .fillRect(Math.round(point.x) - 3, Math.round(point.y) + 1, 6, 8);
      graphics
        .fillStyle(steel)
        .fillRect(Math.round(point.x) - 2, Math.round(point.y) + 2, 4, 6);
    }
  }
  // Station platform on the south side of the loop.
  graphics.fillStyle(ink).fillRect(462, -176, 62, 14);
  graphics.fillStyle(paver).fillRect(463, -175, 60, 12);
  graphics.fillStyle(coral).fillRect(463, -175, 60, 1);
  for (let x = 466; x < 520; x += 8) {
    graphics.fillStyle(steel).fillRect(x, -170, 2, 5);
  }
  // Train of three cars chasing round the loop.
  const trainHead = (elapsedMs / 7200) * Math.PI * 2;
  for (let car = 0; car < 3; car++) {
    const angle = trainHead - car * 0.09;
    const point = coasterPoint(angle);
    graphics
      .fillStyle(ink)
      .fillRect(Math.round(point.x) - 4, Math.round(point.y) - 3, 9, 7);
    graphics
      .fillStyle(car === 0 ? coral : amber)
      .fillRect(Math.round(point.x) - 3, Math.round(point.y) - 2, 7, 5);
    graphics
      .fillStyle(cream, 0.85)
      .fillRect(Math.round(point.x) - 2, Math.round(point.y) - 1, 5, 1);
  }
  graphics
    .fillStyle(foliageMid, 0.25)
    .fillEllipse(coasterCenter.x, coasterCenter.y, 40, 18);
}

/** Airdrop Swings: a hung chair-ring that whirls above the lawn. */
function drawSwings(graphics: Phaser.GameObjects.Graphics, elapsedMs: number) {
  const { center, radius, area } = swings;
  if (!center || !radius) return;
  const { x: cx, y: cy } = center;
  graphics.fillStyle(ink).fillRect(area.x, area.y, area.width, area.height);
  graphics
    .fillStyle(0x2b4440)
    .fillRect(area.x + 1, area.y + 1, area.width - 2, area.height - 2);
  graphics.fillStyle(ink).fillCircle(cx, cy, radius + 2);
  graphics.fillStyle(paverDark).fillCircle(cx, cy, radius);
  graphics.fillStyle(steel).fillCircle(cx, cy, radius - 3);
  graphics.fillStyle(ink).fillCircle(cx, cy, 6);
  graphics.fillStyle(periwinkle).fillCircle(cx, cy, 4);
  graphics.fillStyle(ink).fillRect(cx - 1, cy - radius - 10, 2, 12);
  graphics
    .fillStyle(steel)
    .fillRect(cx - radius + 5, cy - radius - 2, radius * 2 - 10, 2);
  const turn = (elapsedMs / 1500) * Math.PI * 2;
  for (let index = 0; index < 8; index++) {
    const angle = turn + (index / 8) * Math.PI * 2;
    const chairX = Math.round(cx + Math.cos(angle) * (radius - 7));
    const chairY = Math.round(cy + Math.sin(angle) * (radius - 7));
    graphics.fillStyle(ink).fillRect(chairX - 2, chairY - 2, 4, 5);
    graphics
      .fillStyle(index % 2 === 0 ? amber : coral)
      .fillRect(chairX - 1, chairY - 1, 2, 3);
  }
}

/** Token Cups: teacups sliding round a painted saucer. */
function drawTeaCups(graphics: Phaser.GameObjects.Graphics, elapsedMs: number) {
  const { center, radius, area } = teaCups;
  if (!center || !radius) return;
  const { x: cx, y: cy } = center;
  graphics.fillStyle(ink).fillRect(area.x, area.y, area.width, area.height);
  graphics
    .fillStyle(0x27423c)
    .fillRect(area.x + 1, area.y + 1, area.width - 2, area.height - 2);
  graphics.fillStyle(ink).fillCircle(cx, cy, radius + 2);
  graphics.fillStyle(cream, 0.9).fillCircle(cx, cy, radius);
  graphics.fillStyle(mint, 0.55).fillCircle(cx, cy, radius - 4);
  graphics.fillStyle(ink).fillCircle(cx, cy, 5);
  graphics.fillStyle(coral).fillCircle(cx, cy, 3);
  const turn = (elapsedMs / 1100) * Math.PI * 2;
  for (let index = 0; index < 4; index++) {
    const angle = turn + (index / 4) * Math.PI * 2;
    const cupX = Math.round(cx + Math.cos(angle) * (radius - 8));
    const cupY = Math.round(cy + Math.sin(angle) * (radius - 8));
    graphics.fillStyle(ink).fillCircle(cupX, cupY, 4);
    graphics
      .fillStyle(gondolaColors[index % gondolaColors.length])
      .fillCircle(cupX, cupY, 3);
    graphics.fillStyle(cream, 0.8).fillRect(cupX - 3, cupY - 3, 6, 1);
  }
}

/** Whale Hunt: a strength-test booth with a spouting whale target. */
function drawWhaleHunt(
  graphics: Phaser.GameObjects.Graphics,
  elapsedMs: number,
) {
  const { area } = whaleHunt;
  graphics.fillStyle(ink).fillRect(area.x, area.y, area.width, area.height);
  graphics
    .fillStyle(0x2c2f45)
    .fillRect(area.x + 1, area.y + 1, area.width - 2, area.height - 2);
  for (let sx = area.x + 2; sx < area.x + area.width - 2; sx += 8) {
    graphics
      .fillStyle(Math.floor(sx / 8) % 2 === 0 ? periwinkle : cream)
      .fillRect(sx, area.y + 1, 3, 3);
  }
  graphics.fillStyle(0x3f5b74).fillEllipse(area.x + 20, area.y + 22, 22, 11);
  graphics.fillStyle(ink).fillCircle(area.x + 13, area.y + 21, 1);
  graphics
    .fillStyle(cream, 0.7)
    .fillTriangle(
      area.x + 8,
      area.y + 19,
      area.x + 11,
      area.y + 13,
      area.x + 14,
      area.y + 19,
    );
  const spout = Math.floor(elapsedMs / 520) % 3;
  graphics.fillStyle(0x8ed1ff, 0.85);
  for (let index = 0; index <= spout; index++) {
    graphics.fillCircle(area.x + 20 + index * 3, area.y + 10 - index * 2, 2);
  }
  graphics.fillStyle(ink).fillRect(area.x + 27, area.y + 8, 2, 10);
  graphics.fillStyle(coral).fillRect(area.x + 24, area.y + 6, 8, 2);
  graphics.fillStyle(amber).fillRect(area.x + 34, area.y + 6, 3, 3);
}

/** Gasless Karts: a little oval circuit with three karts on it. */
function drawKarts(graphics: Phaser.GameObjects.Graphics, elapsedMs: number) {
  const { area } = karts;
  graphics.fillStyle(ink).fillRect(area.x, area.y, area.width, area.height);
  graphics
    .fillStyle(0x2f3a3d)
    .fillRect(area.x + 1, area.y + 1, area.width - 2, area.height - 2);
  const cx = area.x + area.width / 2;
  const cy = area.y + area.height / 2;
  const rx = area.width / 2 - 8;
  const ry = area.height / 2 - 8;
  graphics.fillStyle(0x3d4a52).fillEllipse(cx, cy, rx * 2, ry * 2);
  graphics.fillStyle(0x2b343a).fillEllipse(cx, cy, rx * 2 - 16, ry * 2 - 18);
  for (let index = 0; index < 24; index++) {
    const angle = (index / 24) * Math.PI * 2;
    graphics
      .fillStyle(index % 2 === 0 ? coral : cream)
      .fillRect(
        Math.round(cx + Math.cos(angle) * (rx - 1)) - 1,
        Math.round(cy + Math.sin(angle) * (ry - 1)) - 1,
        3,
        3,
      );
  }
  for (let index = 0; index < 3; index++) {
    const angle =
      (elapsedMs / (2600 + index * 400)) * Math.PI * 2 + index * 2.1;
    const kartX = Math.round(cx + Math.cos(angle) * (rx - 7));
    const kartY = Math.round(cy + Math.sin(angle) * (ry - 7));
    graphics.fillStyle(ink).fillRect(kartX - 3, kartY - 2, 7, 5);
    graphics
      .fillStyle(gondolaColors[(index + 2) % gondolaColors.length])
      .fillRect(kartX - 2, kartY - 1, 5, 3);
  }
  graphics.fillStyle(ink).fillRect(cx - 9, area.y + 2, 18, 7);
  graphics.fillStyle(amber).fillRect(cx - 8, area.y + 3, 16, 2);
}

export function drawRidesStatic(graphics: Phaser.GameObjects.Graphics) {
  drawFerrisWheelStatic(graphics);
  drawCarouselStatic(graphics);
  drawPlaque(
    graphics,
    wheel.label,
    wheel.area.x + 50,
    wheel.area.y + wheel.area.height - 14,
    wheel.accent,
  );
  drawPlaque(
    graphics,
    carousel.label,
    carousel.area.x + 31,
    carousel.area.y - 12,
    carousel.accent,
  );
  drawPlaque(
    graphics,
    coaster.label,
    coaster.area.x + 88,
    coaster.area.y + 2,
    coaster.accent,
  );
  drawPlaque(
    graphics,
    bumpers.label,
    bumpers.area.x + 92,
    bumpers.area.y + 2,
    bumpers.accent,
  );
  drawPlaque(
    graphics,
    tower.label,
    tower.area.x + 12,
    tower.area.y + tower.area.height,
    tower.accent,
  );
  drawPlaque(
    graphics,
    karts.label,
    karts.area.x + 26,
    karts.area.y - 12,
    karts.accent,
  );
  drawPlaque(
    graphics,
    swings.label,
    swings.area.x + 20,
    swings.area.y - 12,
    swings.accent,
  );
  drawPlaque(
    graphics,
    teaCups.label,
    teaCups.area.x + 22,
    teaCups.area.y - 12,
    teaCups.accent,
  );
}

/** Everything on the rides that moves, drawn after the static pass. */
export function drawRidesMotion(
  graphics: Phaser.GameObjects.Graphics,
  elapsedMs: number,
) {
  drawCoaster(graphics, elapsedMs);
  drawBumpers(graphics, elapsedMs);
  drawDropTower(graphics, elapsedMs);
  drawKarts(graphics, elapsedMs);
  drawWhaleHunt(graphics, elapsedMs);
  drawSwings(graphics, elapsedMs);
  drawTeaCups(graphics, elapsedMs);
  drawFerrisWheelMotion(graphics, elapsedMs);
  drawCarouselMotion(graphics, elapsedMs);
}
