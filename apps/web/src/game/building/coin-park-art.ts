import type Phaser from "phaser";
import {
  type CoinParkStatue,
  coinParkBounds,
  coinParkCenter,
  coinParkRadii,
  coinParkRoad,
  maxHoldingStatues,
} from "./coin-park";
import { fillerRoadCurb } from "./filler-layout";
import { pixelLettering } from "./pixel-lettering";
import { drawTokenLogo } from "./token-logos";

const ink = 0x101d2a;
const steel = 0x52697b;
const lip = 0x95adb6;
const mint = 0x74ead8;
const amber = 0xffbf53;
const asphalt = 0x22323a;
const curb = 0x516a72;
const dash = 0xd9d3a6;
const foliageDark = 0x2e645b;
const foliageMid = 0x3b7b6f;
const foliageLight = 0x82b596;
const paverDark = 0x304553;
const paverLight = 0x3f5766;
const waterDeep = 0x1e5c64;
const waterMid = 0x34888e;

function drawPixelText(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  text: string,
  size: number,
  color = 0xd4e8eb,
) {
  graphics.fillStyle(color);
  for (const pixel of pixelLettering(text, size)) {
    graphics.fillRect(x + pixel.x, y + pixel.y, pixel.size, pixel.size);
  }
}

function drawCornerBench(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
) {
  graphics.fillStyle(ink).fillRect(x, y, 22, 10);
  graphics.fillStyle(steel).fillRect(x + 1, y + 1, 2, 8);
  graphics.fillStyle(steel).fillRect(x + 19, y + 1, 2, 8);
  graphics.fillStyle(0x986447).fillRect(x + 3, y + 2, 16, 6);
  graphics.fillStyle(0xd19867).fillRect(x + 4, y + 3, 14, 3);
}

function drawParkTree(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  variant: 0 | 1 = 0,
) {
  // Ground shadow and tree-well base.
  graphics.fillStyle(0x0a1215, 0.42).fillCircle(x + 2, y + 3, 9);
  graphics.fillStyle(ink).fillRect(x - 4, y + 1, 8, 6);
  graphics.fillStyle(0x233835).fillRect(x - 3, y + 2, 6, 4);
  // Wooden trunk.
  graphics.fillStyle(ink).fillRect(x - 2, y - 2, 4, 6);
  graphics.fillStyle(0x8c5a3c).fillRect(x - 1, y - 1, 2, 5);

  // Layered pixel-art leafy canopy.
  const r = variant === 0 ? 9 : 8;
  const cy = y - 7;
  graphics.fillStyle(ink).fillCircle(x, cy, r + 1);
  graphics.fillStyle(0x25574e).fillCircle(x, cy, r);
  graphics.fillStyle(foliageMid).fillCircle(x - 1, cy - 1, r - 2);
  graphics.fillStyle(0x559d7f).fillCircle(x - 2, cy - 3, Math.max(3, r - 4));
  graphics.fillStyle(foliageLight).fillRect(x - 4, cy - 5, 3, 2);
  graphics.fillStyle(foliageLight).fillRect(x + 1, cy - 4, 2, 2);
}

function drawLampPost(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
) {
  // Ground shadow and cast-iron base.
  graphics.fillStyle(0x0a1215, 0.4).fillRect(x - 2, y + 1, 7, 2);
  graphics.fillStyle(ink).fillRect(x - 2, y - 2, 5, 4);
  graphics.fillStyle(steel).fillRect(x - 1, y - 1, 3, 2);

  // Slender post.
  graphics.fillStyle(ink).fillRect(x - 1, y - 12, 3, 10);
  graphics.fillStyle(lip).fillRect(x, y - 12, 1, 10);

  // Warm glowing lantern head and halo.
  const ly = y - 14;
  graphics.fillStyle(amber, 0.16).fillCircle(x, ly, 9);
  graphics.fillStyle(0xfff2cf, 0.24).fillCircle(x, ly, 5);
  graphics.fillStyle(ink).fillRect(x - 3, ly - 3, 7, 6);
  graphics.fillStyle(steel).fillRect(x - 2, ly - 3, 5, 1);
  graphics.fillStyle(amber).fillRect(x - 2, ly - 1, 5, 3);
  graphics.fillStyle(0xfff4c9).fillRect(x - 1, ly - 1, 3, 2);
  graphics.fillStyle(lip).fillRect(x - 1, ly + 2, 3, 1);
}

function drawCornerPlanter(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  graphics.fillStyle(ink).fillRect(x, y, width, height);
  graphics.fillStyle(lip).fillRect(x + 1, y + height - 3, width - 2, 2);
  graphics.fillStyle(0x223836).fillRect(x + 2, y + 2, width - 4, height - 5);
  for (let px = x + 6; px <= x + width - 7; px += 9) {
    graphics
      .fillStyle(0x40877b)
      .fillTriangle(px, y + height - 4, px - 4, y + 2, px + 4, y + 5);
    graphics
      .fillStyle(foliageLight)
      .fillTriangle(
        px + 1,
        y + height - 4,
        px + 5,
        y + 1,
        px + 4,
        y + height - 5,
      );
  }
}

/**
 * Draws the static horizontal road between the main building and the Coin Park,
 * the same-width Coin Park enclosure, and the circular park grounds.
 */
export function drawCoinParkStatic(scene: Phaser.Scene) {
  const road = scene.add.graphics().setDepth(0);
  const { x: rx, y: ry, width: rw, height: rh } = coinParkRoad;
  // Road shoulder & curbs connecting cleanly to the vertical driveway at x = 349.
  road
    .fillStyle(curb)
    .fillRect(
      rx - fillerRoadCurb,
      ry - fillerRoadCurb,
      rw + fillerRoadCurb,
      fillerRoadCurb,
    );
  road
    .fillStyle(curb)
    .fillRect(
      rx - fillerRoadCurb,
      ry + rh,
      rw + fillerRoadCurb,
      fillerRoadCurb,
    );
  road.fillStyle(curb).fillRect(rx - fillerRoadCurb, ry, fillerRoadCurb, rh);
  // Cover the driveway's west curb across the T-junction.
  road.fillStyle(asphalt).fillRect(rx, ry, rw + fillerRoadCurb, rh);
  road.fillStyle(dash, 0.55);
  const roadMidY = ry + Math.floor(rh / 2);
  for (let dx = rx + 10; dx < rx + rw - 8; dx += 18) {
    road.fillRect(dx, roadMidY, 8, 1);
  }

  const art = scene.add.graphics().setDepth(1);
  const { x, y, width, height } = coinParkBounds;

  // Campus plot pad surround & shadow matching the main building and GPU Farm.
  art.fillStyle(0x263b41).fillRect(x - 5, y - 5, width + 10, height + 10);
  art.fillStyle(0x1c2d33).fillRect(x - 3, y - 3, width + 6, height + 6);
  art.fillStyle(0x0a1215, 0.35).fillRect(x + 3, y + 3, width, height);

  // Outer enclosure wall & recessed courtyard floor.
  art.fillStyle(ink).fillRect(x, y, width, height);
  art.fillStyle(steel).fillRect(x + 1, y + 1, width - 2, height - 3);
  art.fillStyle(lip).fillRect(x + 2, y + 1, width - 4, 1);
  art.fillStyle(mint).fillRect(x + 8, y + 3, 17, 1);
  art.fillStyle(mint).fillRect(x + width - 25, y + 3, 13, 1);
  art.fillStyle(0x21353e).fillRect(x + 4, y + 6, width - 8, height - 10);

  // Header plaque matching "01 / COUNCIL" and "02 / TREASURY".
  art.fillStyle(ink).fillRect(x + 9, y + 9, 104, 14);
  drawPixelText(art, x + 13, y + 11, "03  /  COIN PARK", 1.5);

  // South entrance gate opening directly onto coinParkRoad.
  const cx = coinParkCenter.x;
  const cy = coinParkCenter.y;
  const gateWidth = 22;
  const gateLeft = cx - Math.floor(gateWidth / 2);
  const southEdge = y + height;
  art.fillStyle(curb).fillRect(gateLeft - 3, southEdge, 3, 5);
  art.fillStyle(curb).fillRect(gateLeft + gateWidth, southEdge, 3, 5);
  art.fillStyle(paverDark).fillRect(gateLeft, southEdge - 4, gateWidth, 9);
  art
    .fillStyle(paverLight)
    .fillRect(gateLeft + 2, southEdge - 4, gateWidth - 4, 9);
  art.fillStyle(mint).fillRect(gateLeft + 2, southEdge - 2, gateWidth - 4, 1);
  art.fillStyle(amber).fillRect(gateLeft - 2, southEdge - 4, 2, 4);
  art.fillRect(gateLeft + gateWidth, southEdge - 4, 2, 4);

  // Corner planters and benches framing the circular park.
  drawCornerPlanter(art, x + width - 54, y + 10, 44, 13);
  drawCornerPlanter(art, x + 10, y + height - 23, 44, 13);
  drawCornerPlanter(art, x + width - 54, y + height - 23, 44, 13);
  drawCornerBench(art, x + 18, y + 40);
  drawCornerBench(art, x + width - 40, y + 40);

  // Circular park grounds: outer stone rim, lawn, concentric promenade, and dais.
  const { outer, outerPath, innerDais } = coinParkRadii;
  art.fillStyle(ink).fillCircle(cx, cy, outer + 2);
  art.fillStyle(steel).fillCircle(cx, cy, outer);
  art.fillStyle(lip).fillCircle(cx, cy, outer - 1);
  art.fillStyle(foliageDark).fillCircle(cx, cy, outer - 3);
  art.fillStyle(foliageMid).fillCircle(cx, cy, outer - 6);

  // Outer promenade ring where account-holding statues encircle the top 3.
  art.fillStyle(ink).fillCircle(cx, cy, outerPath + 12);
  art.fillStyle(paverDark).fillCircle(cx, cy, outerPath + 10);
  art.fillStyle(paverLight).fillCircle(cx, cy, outerPath + 8);
  art.fillStyle(ink).fillCircle(cx, cy, outerPath - 10);
  art.fillStyle(foliageDark).fillCircle(cx, cy, outerPath - 11);

  // Radial stone paths connecting the south gate & cardinal sides to the center dais.
  art
    .fillStyle(paverDark)
    .fillRect(cx - 8, cy + innerDais - 2, 16, southEdge - (cy + innerDais) + 2);
  art
    .fillStyle(paverLight)
    .fillRect(cx - 6, cy + innerDais - 2, 12, southEdge - (cy + innerDais) + 2);
  art.fillStyle(paverLight).fillRect(cx - 5, cy - outer + 4, 10, outer * 2 - 8);
  art.fillStyle(paverLight).fillRect(cx - outer + 4, cy - 5, outer * 2 - 8, 10);

  // Central elevated stone dais for BTC, ETH, HBAR statues.
  art.fillStyle(ink).fillCircle(cx, cy, innerDais + 2);
  art.fillStyle(steel).fillCircle(cx, cy, innerDais);
  art.fillStyle(paverLight).fillCircle(cx, cy, innerDais - 3);
  art.lineStyle(1, mint, 0.45).strokeCircle(cx, cy, innerDais - 5);

  // Decorative park centerpiece emblem in the middle of the top-3 triangle.
  art.fillStyle(ink).fillCircle(cx, cy, 10);
  art.fillStyle(steel).fillCircle(cx, cy, 9);
  art.fillStyle(waterDeep).fillCircle(cx, cy, 7);
  art.fillStyle(waterMid).fillCircle(cx, cy, 5);
  art.fillStyle(mint).fillCircle(cx, cy, 2);

  // Trees around the circular park perimeter (back-to-front by Y for depth).
  const trees: readonly (readonly [number, number, 0 | 1])[] = [
    [96, -202, 1],
    [260, -202, 1],
    [48, -162, 0],
    [308, -162, 0],
    [38, -118, 1],
    [318, -118, 1],
    [62, -74, 0],
    [294, -74, 0],
    [104, -52, 1],
    [252, -52, 1],
  ];
  for (const [tx, ty, variant] of trees) {
    drawParkTree(art, tx, ty, variant);
  }

  // Lamp posts around the circular park and flanking the south gate & road.
  const lamps: readonly (readonly [number, number])[] = [
    [70, -192],
    [286, -192],
    [72, -130],
    [284, -130],
    [160, -34],
    [196, -34],
    [64, 14],
    [292, 14],
  ];
  for (const [lx, ly] of lamps) {
    drawLampPost(art, lx, ly);
  }
}

export type CoinParkLogoPool = Readonly<{
  primary: Record<"BTC" | "ETH" | "HBAR", Phaser.GameObjects.Image>;
  holdings: Phaser.GameObjects.Image[];
}>;

export function createCoinParkLogoPool(scene: Phaser.Scene): CoinParkLogoPool {
  return {
    primary: {
      BTC: drawTokenLogo(scene, "BTC", 0, 0, 12).setDepth(2).setVisible(false),
      ETH: drawTokenLogo(scene, "ETH", 0, 0, 12).setDepth(2).setVisible(false),
      HBAR: drawTokenLogo(scene, "HBAR", 0, 0, 12)
        .setDepth(2)
        .setVisible(false),
    },
    holdings: Array.from({ length: maxHoldingStatues }, () =>
      drawTokenLogo(scene, "SAUCE", 0, 0, 8).setDepth(2).setVisible(false),
    ),
  };
}

function drawStatue(
  graphics: Phaser.GameObjects.Graphics,
  statue: CoinParkStatue,
  hovered: boolean,
) {
  const { x, y } = statue.position;
  const half = Math.floor(statue.plinthSize / 2);
  const top = y - half;
  const left = x - half;

  if (hovered) {
    graphics
      .fillStyle(mint, 0.35)
      .fillRect(
        statue.hitArea.x,
        statue.hitArea.y,
        statue.hitArea.width,
        statue.hitArea.height,
      );
  }

  // Pedestal shadow & stepped stone plinth.
  graphics
    .fillStyle(0x0a1215, 0.45)
    .fillRect(left + 2, top + 2, statue.plinthSize, statue.plinthSize);
  graphics
    .fillStyle(hovered ? mint : ink)
    .fillRect(left, top, statue.plinthSize, statue.plinthSize);
  graphics
    .fillStyle(steel)
    .fillRect(left + 1, top + 1, statue.plinthSize - 2, statue.plinthSize - 2);
  graphics.fillStyle(lip).fillRect(left + 2, top + 1, statue.plinthSize - 4, 2);
  graphics
    .fillStyle(statue.accentColor)
    .fillRect(left + 3, top + statue.plinthSize - 4, statue.plinthSize - 6, 2);

  // Sculpted coin medallion elevated above the plinth.
  const my = y + statue.medallionOffsetY;
  graphics
    .fillStyle(hovered ? 0xfff2cf : ink)
    .fillCircle(x, my, statue.medallionRadius);
  graphics
    .fillStyle(statue.accentColor)
    .fillCircle(x, my, statue.medallionRadius - 1.5);
  graphics
    .fillStyle(statue.logoSymbol === "HBAR" ? 0xffffff : 0x172530)
    .fillCircle(x, my, Math.max(2, statue.medallionRadius - 3));
}

/**
 * Draws the dynamic top-3 statues, encircling account-holding statues, their
 * token emblems/monograms, and hover highlights.
 */
export function drawCoinParkDynamic(
  scene: Phaser.Scene,
  graphics: Phaser.GameObjects.Graphics,
  logos: CoinParkLogoPool,
  statues: readonly CoinParkStatue[],
  hovered: CoinParkStatue | undefined,
) {
  for (const image of Object.values(logos.primary)) image.setVisible(false);
  for (const image of logos.holdings) image.setVisible(false);

  let holdingLogoIndex = 0;

  for (const statue of statues) {
    drawStatue(graphics, statue, hovered?.id === statue.id);
    const { x, y } = statue.position;
    const my = y + statue.medallionOffsetY;

    if (statue.tier === "primary" && statue.logoSymbol) {
      const texture = `token-${statue.logoSymbol}`;
      const image = logos.primary[statue.logoSymbol as "BTC" | "ETH" | "HBAR"];
      if (image && scene.textures.exists(texture)) {
        image
          .setTexture(texture)
          .setPosition(x, my)
          .setDisplaySize(statue.logoSize, statue.logoSize)
          .setVisible(true);
      }
      // Crisp monument plaque ticker below the plinth.
      const labelWidth = statue.symbol.length * 4 - 1;
      drawPixelText(
        graphics,
        Math.round(x - labelWidth / 2),
        y + Math.floor(statue.plinthSize / 2) + 2,
        statue.symbol,
        1,
        0xf4e6c9,
      );
      continue;
    }

    if (statue.logoSymbol && holdingLogoIndex < logos.holdings.length) {
      const texture = `token-${statue.logoSymbol}`;
      const image = logos.holdings[holdingLogoIndex++];
      if (scene.textures.exists(texture)) {
        image
          .setTexture(texture)
          .setPosition(x, my)
          .setDisplaySize(statue.logoSize, statue.logoSize)
          .setVisible(true);
        continue;
      }
    }

    // Fallback monogram for held tokens without a bundled logo image.
    const shortTag = statue.symbol
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 4);
    if (shortTag) {
      const textWidth = shortTag.length * 4 - 1;
      drawPixelText(
        graphics,
        Math.round(x - textWidth / 2),
        y + Math.floor(statue.plinthSize / 2) + 2,
        shortTag,
        1,
        0xf4e6c9,
      );
    }
  }
}
