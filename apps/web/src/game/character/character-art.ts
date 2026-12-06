import type Phaser from "phaser";
import type { Area, Position } from "../building/building";

// Original pixel stencils drafted in Antigravity, with one palette per Character.
const councilPortraits = {
  Mira: {
    rows: [
      "....HHHH....",
      "..HHHHHHHH..",
      "..HHHHHHHH..",
      "..HHHSSSHH..",
      "..HSDSSDSH..",
      "..HHSSSSHH..",
      "...SSSSSS...",
      "..DDAAAADD..",
      ".SDCCACCCDS.",
      ".SDCCCACCDS.",
      "..DCCCCACD..",
      "..DDCCCCDD..",
      "...DD..DD...",
    ],
    colors: { H: 0x5a3825, S: 0xf2c29b, C: 0x5985ad, D: 0x1f242d, A: 0xf7ad42 },
  },
  Orin: {
    rows: [
      "...HHHHHH...",
      "..HHHHHHHH..",
      "..HHSHHSHH..",
      "..HSSSSSSH..",
      "..HSDSSDSH..",
      "..HSSSSSSH..",
      "...SSSSSS...",
      "..CCDAADCC..",
      ".SDCDAADCDS.",
      ".SDCCDDCADS.",
      "..DCCDDCCD..",
      "..DDCCCCDD..",
      "...DD..DD...",
    ],
    colors: { H: 0x2e2a3b, S: 0xd99b72, C: 0xa85364, D: 0x1b1924, A: 0xe6d39a },
  },
  Sable: {
    rows: [
      "....CCCC....",
      "..CCCAACCC..",
      "..CCCCCCCC..",
      "..CHHHHHHC..",
      "..CSDSSDSC..",
      "..CDSSSSDC..",
      "...DDDDDD...",
      "..CCACCACC..",
      ".SDCACCACDS.",
      ".SDCCAACCDS.",
      "..DCCAACCD..",
      "..DDCCCCDD..",
      "...DD..DD...",
    ],
    colors: { H: 0xc97a3d, S: 0xad7654, C: 0x3a8060, D: 0x18241e, A: 0x6be0a4 },
  },
  Tess: {
    rows: [
      "...HHHHHH...",
      "..HHHHHHHH..",
      "..HHSSSSHH..",
      "..HSSSSSSH..",
      "..HSDSSDSH..",
      "..HSSSSSSH..",
      "...SSSSSS...",
      "..CCCAACCC..",
      ".SDCCACCCDS.",
      ".SDCCCCCCDS.",
      "..DCCCCCCDD.",
      "..DDCCCCDD..",
      "...DD..DD...",
    ],
    colors: { H: 0x3b2a34, S: 0xe6b48e, C: 0x5c5b9e, D: 0x1b1929, A: 0xf4c95d },
  },
} as const;

const portraits = {
  ...councilPortraits,
  Ward: {
    ...councilPortraits.Orin,
    colors: { H: 0xc3bdb0, S: 0xa9684d, C: 0x327e84, D: 0x162d32, A: 0xaee2db },
  },
  Guard: {
    ...councilPortraits.Sable,
    colors: { H: 0x443b48, S: 0xad7654, C: 0x476b94, D: 0x18212e, A: 0xffce65 },
  },
  Courier: {
    ...councilPortraits.Mira,
    colors: { H: 0x5a3825, S: 0xf2c29b, C: 0xd88c45, D: 0x1f242d, A: 0x74ead8 },
  },
} as const;
type PortraitName = keyof typeof portraits;

export function characterPortrait(name: string) {
  const key = (Object.keys(portraits) as PortraitName[]).find(
    (key) => key.toLowerCase() === name.toLowerCase(),
  );
  return key ? portraits[key] : undefined;
}

export function drawSleepingMira(
  graphics: Phaser.GameObjects.Graphics,
  bed: Area,
) {
  const { H: hair, S: skin, D: dark } = portraits.Mira.colors;
  graphics
    .fillStyle(hair)
    .fillRect(bed.x + 4, bed.y + 4, 9, 9)
    .fillStyle(skin)
    .fillRect(bed.x + 7, bed.y + 6, 6, 6)
    .fillStyle(dark)
    .fillRect(bed.x + 9, bed.y + 8, 3, 1)
    .lineStyle(1, 0xd4e8eb)
    .strokePoints([
      { x: bed.x + 9, y: bed.y - 9 },
      { x: bed.x + 13, y: bed.y - 9 },
      { x: bed.x + 9, y: bed.y - 5 },
      { x: bed.x + 13, y: bed.y - 5 },
    ]);
}

const pixelSize = 2;

// Positions are ground anchors; the sprite extends above them.
export function characterSpriteBounds(
  position: Position,
  name: PortraitName,
): Area {
  const { rows } = portraits[name];
  const width = rows[0].length * pixelSize;
  return {
    x: Math.round(position.x) - width / 2,
    y: Math.round(position.y) - 18,
    width,
    height: rows.length * pixelSize,
  };
}

export function drawCharacter(
  graphics: Phaser.GameObjects.Graphics,
  position: Position,
  name: PortraitName,
  stride: -1 | 0 | 1,
) {
  const { rows, colors } = portraits[name];
  const { x: left, y: top } = characterSpriteBounds(position, name);
  graphics
    .fillStyle(0x1e161a, 0.35)
    .fillEllipse(position.x, position.y + 7, 22, 8);
  rows.forEach((row, rowIndex) => {
    for (let column = 0; column < row.length; column++) {
      const color = colors[row[column] as keyof typeof colors];
      if (color === undefined) continue;
      const footLift =
        rowIndex === rows.length - 1 &&
        (column < row.length / 2 ? stride > 0 : stride < 0)
          ? 1
          : 0;
      graphics
        .fillStyle(color)
        .fillRect(
          left + column * pixelSize,
          top + rowIndex * pixelSize - footLift,
          pixelSize,
          pixelSize,
        );
    }
  });
}
