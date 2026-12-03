import { frontdeskTables } from "./building";
import {
  Character,
  type CharacterName,
  characterNames,
} from "./character/character";

const assignedDesks = {
  Mira: "BTC",
  Orin: "ETH",
  Sable: "HBAR",
} satisfies Record<CharacterName, keyof typeof frontdeskTables>;

export class Game {
  readonly characters: readonly Character[] = characterNames.map((name) => {
    const desk = frontdeskTables[assignedDesks[name]];
    return new Character(name, { x: desk.x + 24, y: desk.y });
  });
}
