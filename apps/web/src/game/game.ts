import { frontdeskTables } from "./building";
import { Character } from "./character";

const roster = ["Mira", "Orin", "Sable"] as const;

export class Game {
  readonly characters: readonly Character[] = roster.map((name, index) => {
    const desk = frontdeskTables[index];
    return new Character(name, { x: desk.x + 24, y: desk.y });
  });
}
