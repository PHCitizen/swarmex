import type { AppEvent } from "../app-event";
import { councilChairs, frontdeskTables } from "./building/building";
import { planFloorTrip } from "./building/building-navigation";
import { Character } from "./character/character";
import {
  NewsReader,
  newsReaderAgentId,
} from "./character/news-reader/news-reader";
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
  isCompletionConfigured?: () => boolean;
}>;

const regularCharacters = [
  { name: "Orin", ticker: "ETH" },
  { name: "Sable", ticker: "HBAR" },
] as const;
type RegularCharacterName = (typeof regularCharacters)[number]["name"];

const roster = regularCharacters.map(({ name, ticker }) => {
  const desk = frontdeskTables[ticker];
  const start = { x: desk.x + 24, y: desk.y };
  const chair = councilChairs[name];
  return {
    name,
    agentId: name.toLowerCase(),
    start,
    chair,
    findPath: planFloorTrip(start, chair),
  };
});

export const characterRoster: readonly {
  name: RegularCharacterName;
  agentId: string;
}[] = roster;

const councilRoster = [
  { agentId: newsReaderAgentId, chair: councilChairs.Mira },
  ...roster,
];

export class Game {
  readonly characters: readonly Character[] = roster.map(
    ({ name, agentId, start, findPath }) =>
      new Character(name, agentId, start, findPath),
  );

  readonly news = new NewsCity();
  readonly newsReader: NewsReader;
  readonly inhabitants: readonly (NewsReader | Character)[];
  readonly #councilMembers: readonly CouncilJokeMember[];

  constructor(private readonly options: GameOptions = {}) {
    this.newsReader = new NewsReader({
      isCompletionConfigured: options.isCompletionConfigured ?? (() => false),
      mailbox: this.news.mailbox,
      completion: options.completion,
    });
    this.inhabitants = [this.newsReader, ...this.characters];
    this.#councilMembers = councilRoster.map(({ agentId, chair }, index) => ({
      agentId,
      chair,
      isSeated: () => {
        const { position, activity } = this.inhabitants[index].state;
        return (
          activity === "seated" &&
          position.x === chair.x &&
          position.y === chair.y
        );
      },
    }));
  }

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    const disconnectInhabitants = this.inhabitants.map((inhabitant) =>
      inhabitant.connect(events),
    );
    const disconnectCouncil = registerCouncilSeating(events, councilRoster);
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
      for (const disconnect of disconnectInhabitants) disconnect();
    };
  }

  advance(elapsedMs: number): void {
    for (const inhabitant of this.inhabitants) inhabitant.advance(elapsedMs);
    this.news.advance(elapsedMs);
  }
}
