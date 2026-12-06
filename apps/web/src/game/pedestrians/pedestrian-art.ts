import type Phaser from "phaser";
import type { Area, Position } from "../building/building";
import type { PedestrianState } from "./pedestrian";
import type {
  PedestrianAppearance,
  PedestrianStencil,
} from "./pedestrian-appearance";

const pixelSize = 2;
const rowsByStencil: Record<PedestrianStencil, readonly string[]> = {
  jacket: [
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
    "..DPCCCCPD..",
    "..PP....PP..",
    "...PP..PP...",
  ],
  coat: [
    "....HHHH....",
    "..HHHHHHHH..",
    "..HHHHHHHH..",
    "..HHSSSSHH..",
    "..HSDSSDSH..",
    "..HHSSSSHH..",
    "...SSSSSS...",
    "..DDAAAADD..",
    ".SDCCACCCDS.",
    ".SDCCCACCDS.",
    "..DCCCCACD..",
    "..DCCCCCCD..",
    "..DCCCCCCD..",
    "...PP..PP...",
  ],
  dress: [
    "....HHHH....",
    "..HHHHHHHH..",
    "..HHHHHHHH..",
    "..HSSSSSSH..",
    "..HSDSSDSH..",
    "..HSSSSSSH..",
    "...SSSSSS...",
    "..DDAAAADD..",
    ".SDCCCCCCDS.",
    ".SDCAACCCDS.",
    "..DCCCCCCD..",
    "..DCCCCCCD..",
    "..DCCCCCCD..",
    "...PP..PP...",
  ],
};

export type PedestrianFacing = "front" | "back" | "left" | "right";

export function facingFromHeading(heading: Position): PedestrianFacing {
  if (Math.abs(heading.x) >= Math.abs(heading.y)) {
    return heading.x < 0 ? "left" : "right";
  }
  return heading.y < 0 ? "back" : "front";
}

export function pedestrianSpriteBounds(
  position: Position,
  appearance: Pick<PedestrianAppearance, "stencil">,
): Area {
  const rows = rowsByStencil[appearance.stencil];
  const width = rows[0].length * pixelSize;
  return {
    x: Math.round(position.x) - width / 2,
    y: Math.round(position.y) - 18,
    width,
    height: rows.length * pixelSize,
  };
}

/** Draws one walker with the city's ground-anchored pixel scale. */
export function drawPedestrian(
  graphics: Phaser.GameObjects.Graphics,
  person: PedestrianState,
) {
  const { appearance, activity, position, stride } = person;
  const facing = facingFromHeading(person.heading);
  const seated = activity === "sitting";
  const ground = seated ? { x: position.x, y: position.y + 4 } : position;
  const rows = rowsByStencil[appearance.stencil];
  const { x: left, y: top } = pedestrianSpriteBounds(ground, appearance);
  const palette: Record<string, number> = {
    H: appearance.hair,
    S: appearance.skin,
    C: appearance.top,
    A: appearance.accent,
    P: appearance.bottom,
    D: appearance.dark,
  };

  graphics
    .fillStyle(0x1e161a, 0.35)
    .fillEllipse(position.x, position.y + 7, 22, 8);

  rows.forEach((row, rowIndex) => {
    const back = facing === "back" && rowIndex >= 3 && rowIndex <= 6;
    for (let column = 0; column < row.length; column++) {
      const character = row[column];
      let color = palette[character];
      if (color === undefined) continue;
      if (back && (character === "S" || character === "D")) {
        color = appearance.hair;
      }
      const drawColumn = facing === "left" ? row.length - 1 - column : column;
      const footLift =
        rowIndex === rows.length - 1 &&
        (drawColumn < row.length / 2 ? stride > 0 : stride < 0)
          ? 1
          : 0;
      graphics
        .fillStyle(color)
        .fillRect(
          left + drawColumn * pixelSize,
          top + rowIndex * pixelSize - footLift,
          pixelSize,
          pixelSize,
        );
    }
  });

  // A single leading cheek pixel makes left/right travel readable at city
  // scale without redrawing the whole stencil per direction.
  if (!seated && facing !== "back" && facing !== "front") {
    const column = facing === "right" ? 9 : 2;
    graphics
      .fillStyle(appearance.skin)
      .fillRect(
        left + column * pixelSize,
        top + 4 * pixelSize,
        pixelSize,
        pixelSize,
      );
  }
}

export function drawPedestrians(
  graphics: Phaser.GameObjects.Graphics,
  people: readonly PedestrianState[],
) {
  for (const person of people) drawPedestrian(graphics, person);
}
