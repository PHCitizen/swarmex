import type { AppEvent } from "../app-event";
import { councilChairs, frontdeskTables } from "./building";
import { planFloorTrip } from "./building-navigation";
import {
  Character,
  type CharacterName,
  characterNames,
} from "./character/character";
import { registerCouncilSeating } from "./council-seating";

const assignedDesks = {
  Mira: "BTC",
  Orin: "ETH",
  Sable: "HBAR",
} satisfies Record<CharacterName, keyof typeof frontdeskTables>;

const roster = characterNames.map((name, index) => {
  const desk = frontdeskTables[assignedDesks[name]];
  const start = { x: desk.x + 24, y: desk.y };
  const chair = councilChairs[index];
  return {
    name,
    agentId: name.toLowerCase(),
    start,
    chair,
    findPath: planFloorTrip(start, chair),
  };
});

export const characterRoster: readonly {
  name: CharacterName;
  agentId: string;
}[] = roster;

export class Game {
  readonly characters: readonly Character[] = roster.map(
    ({ name, agentId, start, findPath }) =>
      new Character(name, agentId, start, findPath),
  );

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    const disconnectCharacters = this.characters.map((character) =>
      character.connect(events),
    );
    const disconnectCouncil = registerCouncilSeating(events, roster);
    return () => {
      disconnectCouncil();
      for (const disconnect of disconnectCharacters) disconnect();
    };
  }

  advance(elapsedMs: number): void {
    for (const character of this.characters) character.advance(elapsedMs);
  }
}
