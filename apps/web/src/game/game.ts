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
import type {
  PortfolioManagerOptions,
  SelectedWallet,
} from "./council/portfolio-manager";
import type { DebateOptions } from "./council/trade-debate";
import { MarketDelivery } from "./market/market-delivery";
import { DeliveryTraffic } from "./news/delivery-traffic";
import { NewsCity } from "./news/news-city";
import { PedestrianCrowd } from "./pedestrians/pedestrian-crowd";
import { Traffic } from "./traffic/traffic";

export type GameOptions = Readonly<{
  completion?: ChatCompletion;
  readMarketSnapshot?: DebateOptions["readMarketSnapshot"];
  selectedWallet?: SelectedWallet;
  readWalletBalances?: PortfolioManagerOptions["readWalletBalances"];
  quoteSwap?: PortfolioManagerOptions["quoteSwap"];
  tessMemory?: PortfolioManagerOptions["tessMemory"];
  wardMemory?: NonNullable<CouncilOptions["portfolio"]>["wardMemory"];
  now?: () => number;
  isCompletionConfigured?: () => boolean;
  onHandoff?: CouncilOptions["onHandoff"];
  onRecommendation?: CouncilOptions["onRecommendation"];
  onWardReview?: CouncilOptions["onWardReview"];
  newsReaderCooldownMs?: () => number;
}>;

function deskStart(desk: { x: number; y: number }) {
  return { x: desk.x + 24, y: desk.y };
}

const regularCharacters = [
  { name: "Orin", start: deskStart(frontdeskTables.ETH) },
  { name: "Sable", start: deskStart(frontdeskTables.HBAR) },
  { name: "Tess", start: deskStart(frontdeskTables.BTC) },
  { name: "Ward", start: { x: 40, y: 112 } },
] as const;
type RegularCharacterName = (typeof regularCharacters)[number]["name"];

const roster = regularCharacters.map(({ name, start }) => {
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

  readonly #traffic = new DeliveryTraffic();
  readonly news = new NewsCity(this.#traffic);
  readonly market = new MarketDelivery(this.#traffic);
  // Ambient city life: walkers use the sidewalk graph, cars yield to them.
  readonly pedestrians = new PedestrianCrowd();
  readonly traffic = new Traffic();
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
      onRecommendation: options.onRecommendation,
      onWardReview: options.onWardReview,
      debate:
        options.completion && options.readMarketSnapshot
          ? {
              completion: options.completion,
              readMarketSnapshot: options.readMarketSnapshot,
              now: options.now,
            }
          : undefined,
      portfolio:
        options.completion &&
        options.selectedWallet &&
        options.readWalletBalances &&
        options.quoteSwap
          ? {
              completion: options.completion,
              selectedWallet: options.selectedWallet,
              readWalletBalances: options.readWalletBalances,
              quoteSwap: options.quoteSwap,
              tessMemory: options.tessMemory,
              wardMemory: options.wardMemory,
              now: options.now,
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
    const disconnectMarket = this.market.connect(events);
    return () => {
      disconnectMarket();
      disconnectNews();
      disconnectCouncil();
      for (const disconnect of disconnectInhabitants) disconnect();
    };
  }

  advance(elapsedMs: number): void {
    for (const inhabitant of this.inhabitants) inhabitant.advance(elapsedMs);
    this.#council.advance(elapsedMs);
    this.news.advance(elapsedMs);
    this.market.advance(elapsedMs);
    this.pedestrians.advance(elapsedMs);
    this.traffic.advance(
      elapsedMs,
      this.pedestrians.snapshot.map((person) => person.position),
    );
  }
}
