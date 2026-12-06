import type Phaser from "phaser";
import { type Area, worldSize } from "../building/building";
import { pixelLettering } from "../building/pixel-lettering";
import { newsRoadInView, worldBounds } from "../building/world-layout";
import { avenue, mailbox, outboundLaneY, returnLaneY } from "./city-layout";
import type { NewsCitySnapshot, NewsOutlet, VehicleState } from "./news-city";

const ink = 0x101d2a;
const signInk = 0x0d1a21;
const highlight = 0xf4e6c9;

function sanitize(value: string): string {
  return (
    value
      .toUpperCase()
      .replace(/[^A-Z0-9/ ]/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "NEWS"
  );
}

function signLettering(value: string, maxWidth: number) {
  const text = sanitize(value);
  const size =
    [2, 1.5, 1].find((candidate) => text.length * 4 * candidate <= maxWidth) ??
    1;
  const maxCharacters = Math.max(1, Math.floor(maxWidth / (4 * size)));
  const clipped = text.slice(0, maxCharacters).trim();
  return {
    text: clipped,
    size,
    width: (clipped.length * 4 - 1) * size,
  };
}

function drawLettering(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  value: string,
  size: number,
  color: number,
) {
  graphics.fillStyle(color);
  for (const pixel of pixelLettering(value, size)) {
    graphics.fillRect(x + pixel.x, y + pixel.y, pixel.size, pixel.size);
  }
}

function drawRoofDetails(
  graphics: Phaser.GameObjects.Graphics,
  outlet: NewsOutlet,
  elapsedMs: number,
) {
  const { area, appearance, slot } = outlet;
  const { x, y, width, height } = area;
  const far = slot.side === "north" ? 1 : -1;
  const farY = slot.side === "north" ? y + 7 : y + height - 7;

  if (appearance.style === "tower") {
    const mastX = x + width - 9;
    graphics.fillStyle(ink).fillRect(mastX, farY - 2, 2, 6);
    const lit = Math.floor(elapsedMs / 600) % 2 === 0;
    graphics
      .fillStyle(lit ? 0xf47b68 : 0x5a2a2a)
      .fillCircle(mastX + 1, farY - 4, 2);
    graphics.fillStyle(ink).fillRect(x + 7, farY - 3, 12, 7);
    graphics.fillStyle(appearance.trim).fillRect(x + 8, farY - 2, 10, 5);
    graphics
      .fillStyle(appearance.accent, 0.75)
      .fillRect(x + width - 24, farY - 2, 9, 2);
  } else if (appearance.style === "warehouse") {
    for (const offset of [7, 14]) {
      graphics
        .fillStyle(ink)
        .fillRect(x + offset, farY - 2, width - offset * 2, 5);
      graphics
        .fillStyle(appearance.accent, 0.8)
        .fillRect(x + offset + 1, farY - 1, width - offset * 2 - 2, 3);
    }
    graphics.fillStyle(0x6b4d32).fillRect(x + 6, farY + 5 * far, 5, 5);
    graphics.fillStyle(0x8a6742).fillRect(x + 7, farY + 5 * far + 1, 3, 3);
  } else {
    const dishX = x + 10;
    graphics.fillStyle(0x95adb6).fillCircle(dishX, farY, 4);
    graphics.fillStyle(ink).fillCircle(dishX, farY, 2);
    graphics.fillStyle(ink).fillRect(dishX - 1, farY - 6, 2, 6);
    graphics.fillStyle(0x2d4650).fillRect(x + width - 27, farY - 2, 17, 6);
    for (let i = 0; i < 4; i++) {
      graphics
        .fillStyle(appearance.accent, 0.85)
        .fillRect(x + width - 26 + i * 4, farY - 1, 2, 4);
    }
  }
}

export function drawOutlet(
  graphics: Phaser.GameObjects.Graphics,
  outlet: NewsOutlet,
  elapsedMs: number,
) {
  const { area, appearance, slot } = outlet;
  const { x, y, width, height } = area;

  // Plot pad keeps each building visually separate from its neighbors.
  graphics.fillStyle(0x263b41).fillRect(x - 5, y - 5, width + 10, height + 10);
  graphics.fillStyle(0x1c2d33).fillRect(x - 3, y - 3, width + 6, height + 6);
  graphics.fillStyle(0x0a1215, 0.35).fillRect(x + 3, y + 3, width, height);

  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics
    .fillStyle(appearance.wall)
    .fillRect(x + 1, y + 1, width - 2, height - 2);
  graphics
    .fillStyle(appearance.roof)
    .fillRect(x + 3, y + 3, width - 6, height - 6);
  graphics.fillStyle(appearance.trim).fillRect(x + 3, y + 3, width - 6, 1);
  graphics.fillRect(x + 3, y + height - 4, width - 6, 1);

  drawRoofDetails(graphics, outlet, elapsedMs);

  const bandWidth = width - 10;
  const bandX = x + 5;
  const bandY = y + Math.round(height / 2) - 6 + (outlet.signOffsetY ?? 0);
  const sign = signLettering(outlet.displayName, bandWidth - 4);
  graphics.fillStyle(signInk).fillRect(bandX, bandY, bandWidth, 13);
  graphics.fillStyle(appearance.accent).fillRect(bandX, bandY, bandWidth, 1);
  graphics.fillRect(bandX, bandY + 12, bandWidth, 1);
  drawLettering(
    graphics,
    bandX + Math.round((bandWidth - sign.width) / 2),
    bandY + 4,
    sign.text,
    sign.size,
    highlight,
  );

  // Loading bay always faces the avenue.
  const bayWidth = 16;
  const bayX = Math.round(slot.centerX - bayWidth / 2);
  const bayY = slot.side === "north" ? y + height - 3 : y + 1;
  graphics.fillStyle(signInk).fillRect(bayX, bayY, bayWidth, 4);
  graphics
    .fillStyle(appearance.accent)
    .fillRect(bayX + 1, bayY + 1, bayWidth - 2, 1);
  graphics.fillStyle(signInk).fillRect(bayX + 2, bayY + 2, 2, 2);
  graphics.fillRect(bayX + bayWidth - 4, bayY + 2, 2, 2);
}

function drawVehicle(
  graphics: Phaser.GameObjects.Graphics,
  vehicle: VehicleState,
  highlighted: boolean,
) {
  const { x, y } = vehicle.position;
  graphics.fillStyle(0x0a1215, 0.4).fillEllipse(x, y + 5, 20, 7);
  const body = highlighted ? 0x9cff39 : 0xd8e6e2;

  if (vehicle.heading.x !== 0) {
    const left = Math.round(x) - 9;
    const facing = vehicle.heading.x;
    graphics.fillStyle(ink).fillRect(left - 1, y - 6, 20, 12);
    graphics.fillStyle(body).fillRect(left, y - 5, 18, 10);
    graphics.fillStyle(vehicle.accent).fillRect(left, y - 5, 18, 3);
    graphics
      .fillStyle(0x2d4650)
      .fillRect(facing >= 0 ? left + 11 : left + 1, y - 4, 6, 5);
    graphics.fillStyle(ink);
    graphics.fillRect(left + 3, y - 7, 4, 2);
    graphics.fillRect(left + 3, y + 5, 4, 2);
    graphics.fillRect(left + 12, y - 7, 4, 2);
    graphics.fillRect(left + 12, y + 5, 4, 2);
    graphics
      .fillStyle(highlight)
      .fillRect(facing >= 0 ? left + 17 : left, y - 2, 1, 2);
  } else {
    const top = Math.round(y) - 9;
    const facing = vehicle.heading.y;
    graphics.fillStyle(ink).fillRect(x - 6, top - 1, 12, 20);
    graphics.fillStyle(body).fillRect(x - 5, top, 10, 18);
    graphics.fillStyle(vehicle.accent).fillRect(x - 5, top, 3, 18);
    graphics
      .fillStyle(0x2d4650)
      .fillRect(x - 4, facing >= 0 ? top + 11 : top + 1, 5, 6);
    graphics.fillStyle(ink);
    graphics.fillRect(x - 7, top + 3, 2, 4);
    graphics.fillRect(x + 5, top + 3, 2, 4);
    graphics.fillRect(x - 7, top + 12, 2, 4);
    graphics.fillRect(x + 5, top + 12, 2, 4);
    graphics
      .fillStyle(highlight)
      .fillRect(x - 1, facing >= 0 ? top + 17 : top, 2, 1);
  }

  // Envelope badge identifies the vehicle as a news courier.
  graphics.fillStyle(ink).fillRect(x - 4, y - 4, 8, 6);
  graphics.fillStyle(vehicle.accent).fillRect(x - 3, y - 3, 6, 4);
  graphics.fillStyle(ink).fillRect(x - 2, y - 2, 4, 1);
}

function drawDeliveryBurst(
  graphics: Phaser.GameObjects.Graphics,
  accent: number,
  elapsedMs: number,
  position: VehicleState["position"],
) {
  const pulse = 1 + Math.sin(elapsedMs / 80) * 0.4;
  graphics
    .lineStyle(1, accent, 0.85)
    .strokeCircle(position.x, position.y - 14, 5 * pulse);
  graphics.strokeCircle(position.x, position.y - 14, 9 * pulse);
}

export function drawNewsCity(
  graphics: Phaser.GameObjects.Graphics,
  snapshot: NewsCitySnapshot,
  elapsedMs: number,
  highlightVehicles = false,
) {
  for (const outlet of snapshot.outlets) {
    drawOutlet(graphics, outlet, elapsedMs);
  }
  for (const vehicle of snapshot.vehicles) {
    if (vehicle.waiting) continue;
    drawVehicle(graphics, vehicle, highlightVehicles);
  }
  for (const vehicle of snapshot.vehicles) {
    if (!vehicle.waiting && vehicle.delivering) {
      drawDeliveryBurst(graphics, vehicle.accent, elapsedMs, vehicle.position);
    }
  }
}

/** Static roads, curbs, lamps, and the main building's mailbox. */
export function drawCityGround(scene: Phaser.Scene) {
  const ground = scene.add.graphics().setDepth(0);
  ground
    .fillStyle(0x1b2f36)
    .fillRect(
      avenue.x,
      worldBounds.y,
      worldSize.width - avenue.x,
      worldBounds.height,
    );

  const road = scene.add.graphics().setDepth(0);
  let roadWidth: number | undefined;
  const extendRoad = (view: Pick<Area, "x" | "width">) => {
    const extent = newsRoadInView(view);
    if (extent.width === roadWidth) return;
    roadWidth = extent.width;
    road
      .clear()
      .fillStyle(0x516a72)
      .fillRect(avenue.x, avenue.y - 3, extent.width, 3);
    road.fillRect(avenue.x, avenue.y + avenue.height, extent.width, 3);
    road
      .fillStyle(0x22323a)
      .fillRect(avenue.x, avenue.y, extent.width, avenue.height);
    road.fillStyle(0xd9d3a6, 0.55);
    for (let x = avenue.x + 8; x < avenue.x + extent.width - 4; x += 18) {
      road.fillRect(x, (outboundLaneY + returnLaneY) / 2, 9, 1);
    }
    road.fillStyle(0x8fb3b8, 0.25);
    road.fillRect(avenue.x, outboundLaneY - 6, extent.width, 1);
    road.fillRect(avenue.x, returnLaneY + 5, extent.width, 1);
  };

  for (let x = avenue.x + 22; x < worldSize.width - 10; x += 72) {
    ground.fillStyle(0x2b4a45).fillRect(x, avenue.y - 9, 1, 6);
    ground.fillStyle(0x74ead8).fillCircle(x, avenue.y - 10, 2);
    ground
      .fillStyle(0x2b4a45)
      .fillRect(x + 36, avenue.y + avenue.height + 3, 1, 6);
    ground
      .fillStyle(0xffbf53)
      .fillCircle(x + 36, avenue.y + avenue.height + 10, 2);
  }

  drawMailbox(ground);
  extendRoad({ x: 0, width: worldSize.width });
  return extendRoad;
}

function drawMailbox(graphics: Phaser.GameObjects.Graphics) {
  const { x, y, width, height } = mailbox;
  graphics.fillStyle(ink).fillRect(x + 1, y + 2, width, height);
  graphics.fillStyle(0x95adb6).fillRect(x, y, width, height - 2);
  graphics.fillStyle(0x52697b).fillRect(x + 2, y + 2, width - 4, height - 6);
  graphics.fillStyle(0x74ead8).fillRect(x + 3, y + 3, width - 6, 2);
  graphics.fillStyle(ink).fillRect(x + width / 2 - 1, y + height, 2, 8);
  graphics.fillStyle(0xf47b68).fillRect(x + width, y - 1, 2, 5);
  graphics.fillRect(x + width + 2, y - 1, 4, 3);
}
