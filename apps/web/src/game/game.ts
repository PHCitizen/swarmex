import type { AppEvent } from "../app-event";
import { councilChairs, frontdeskTables } from "./building/building";
import { planFloorTrip } from "./building/building-navigation";
import {
  Character,
  type CharacterName,
  characterNames,
} from "./character/character";
import type { ChatCompletion } from "./completion/chat-completion";
import {
  type CouncilJokeMember,
  registerCouncilJoke,
} from "./council/council-joke";
import { registerCouncilSeating } from "./council/council-seating";
import { NewsCity } from "./news/news-city";

export type GameOptions = Readonly<{
  completion?: ChatCompletion;
  random?: () => number;
}>;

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

  readonly news = new NewsCity();

  readonly #councilMembers: readonly CouncilJokeMember[] = roster.map(
    ({ agentId, chair }, index) => ({
      agentId,
      chair,
      isSeated: () => {
        const { position, activity } = this.characters[index].state;
        return (
          activity === "seated" &&
          position.x === chair.x &&
          position.y === chair.y
        );
      },
    }),
  );

  constructor(private readonly options: GameOptions = {}) {}

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    const disconnectCharacters = this.characters.map((character) =>
      character.connect(events),
    );
    const disconnectCouncil = registerCouncilSeating(events, roster);
    const disconnectNews = this.news.connect(events);
    const disconnectJoke = this.options.completion
      ? registerCouncilJoke({
          events,
          roster: this.#councilMembers,
          completion: this.options.completion,
          random: this.options.random,
        })
      : undefined;
    return () => {
      disconnectJoke?.();
      disconnectNews();
      disconnectCouncil();
      for (const disconnect of disconnectCharacters) disconnect();
    };
  }

  advance(elapsedMs: number): void {
    for (const character of this.characters) character.advance(elapsedMs);
    this.news.advance(elapsedMs);
  }
}
