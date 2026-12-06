import type { AppEvent } from "../app-event";
import { councilChairs, frontdeskTables } from "./building/building";
import { planFloorTrip } from "./building/building-navigation";
import { Character } from "./character/character";
import {
  NewsReader,
  newsReaderAgentId,
} from "./character/news-reader/news-reader";
import type { ChatCompletion } from "./completion/chat-completion";
import { Council, type CouncilOptions } from "./council/council";
import type { DebateOptions } from "./council/trade-debate";
import { NewsCity } from "./news/news-city";

export type GameOptions = Readonly<{
  completion?: ChatCompletion;
  readMarketSnapshot?: DebateOptions["readMarketSnapshot"];
  isCompletionConfigured?: () => boolean;
  onHandoff?: CouncilOptions["onHandoff"];
  newsReaderCooldownMs?: () => number;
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
  readonly #council: Council;

  constructor(options: GameOptions = {}) {
    this.newsReader = new NewsReader({
      isCompletionConfigured: options.isCompletionConfigured ?? (() => false),
      mailbox: this.news.mailbox,
      completion: options.completion,
      cooldownMs: options.newsReaderCooldownMs,
    });
    this.inhabitants = [this.newsReader, ...this.characters];
    this.#council = new Council({
      roster: councilRoster,
      brieferAgentId: newsReaderAgentId,
      onHandoff: options.onHandoff,
      debate:
        options.completion && options.readMarketSnapshot
          ? {
              completion: options.completion,
              readMarketSnapshot: options.readMarketSnapshot,
            }
          : undefined,
    });
  }

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    const disconnectInhabitants = this.inhabitants.map((inhabitant) =>
      inhabitant.connect(events),
    );
    const disconnectCouncil = this.#council.connect(events);
    const disconnectNews = this.news.connect(events);
    return () => {
      disconnectNews();
      disconnectCouncil();
      for (const disconnect of disconnectInhabitants) disconnect();
    };
  }

  advance(elapsedMs: number): void {
    for (const inhabitant of this.inhabitants) inhabitant.advance(elapsedMs);
    this.#council.advance(elapsedMs);
    this.news.advance(elapsedMs);
  }
}
