import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../app-event";
import type { Position } from "../building/building";
import { createMoveId } from "../character/move-id";
import {
  type PortfolioLine,
  type PortfolioManagerOptions,
  type PortfolioRecommendation,
  recommendTrade,
  type SelectedWallet,
  tessNoTrade,
} from "./portfolio-manager";
import { reviewRecommendation, reviewRequired } from "./risk-review";
import {
  type DebateLine,
  type DebateOptions,
  debateTrade,
  firstDebateTurn,
  noTrade,
  type TradeSignalHandoff,
} from "./trade-debate";

export const councilSeatingTimeoutMs = 30_000;
export const councilBriefingDurationMs = 5_000;
const debateTurnTimeoutMs = 45_000;
type CouncilStart = Extract<Events, { type: "council:start" }>;

type DebateState = {
  phase: "debate";
  dialogue: ReturnType<typeof debateTrade>;
  cancel: AbortController;
  turn: "waiting" | "speaking" | "closing";
  remainingMs: number;
  waitingFor: string;
  handoff?: TradeSignalHandoff;
};

type PortfolioState = {
  phase: "portfolio";
  cancel: AbortController;
  stopWalletWatch: () => void;
  turn: "recommending" | "recommendation" | "reviewing" | "verdict";
  remainingMs: number;
  recommendation?: PortfolioRecommendation;
};

type WalletCouncilOptions = PortfolioManagerOptions &
  Readonly<{
    selectedWallet: SelectedWallet;
    wardMemory?: Parameters<typeof reviewRecommendation>[1];
  }>;

const walletChanged = "The selected wallet changed.";

export type CouncilMember = Readonly<{
  agentId: string;
  chair: Position;
}>;

export type CouncilOptions = Readonly<{
  roster: readonly CouncilMember[];
  brieferAgentId: string;
  debate?: DebateOptions;
  portfolio?: WalletCouncilOptions;
  onHandoff?: (signal: TradeSignalHandoff) => void;
  onRecommendation?: (recommendation: PortfolioRecommendation) => void;
}>;

type PendingMove = Readonly<{
  agentId: string;
  chair: Position;
}>;

type CouncilState =
  | { phase: "idle" }
  | {
      phase: "seating";
      meeting: CouncilStart;
      pendingMoves: Map<string, PendingMove>;
      remainingMs: number;
    }
  | {
      phase: "briefing";
      meeting: CouncilStart;
      remainingMs: number;
      justStarted: boolean;
    }
  | DebateState
  | PortfolioState;

/**
 * Coordinates a Council gathering across the event bus from `council:start`
 * through seating, briefing, debate, and (when configured) quoting and review.
 */
export class Council {
  readonly #roster: readonly CouncilMember[];
  readonly #brieferAgentId: string;
  readonly #debate: DebateOptions | undefined;
  readonly #portfolio: WalletCouncilOptions | undefined;
  readonly #onHandoff: ((signal: TradeSignalHandoff) => void) | undefined;
  readonly #onRecommendation:
    | ((recommendation: PortfolioRecommendation) => void)
    | undefined;
  #events: Pick<AppEvent, "addEventListener" | "dispatchEvent"> | undefined;
  #state: CouncilState = { phase: "idle" };

  constructor({
    roster,
    brieferAgentId,
    debate,
    portfolio,
    onHandoff,
    onRecommendation,
  }: CouncilOptions) {
    this.#debate = debate;
    this.#portfolio = portfolio;
    this.#onHandoff = onHandoff;
    this.#onRecommendation = onRecommendation;
    this.#roster = roster;
    this.#brieferAgentId = brieferAgentId;
  }

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    this.#events = events;

    const stopStart = events.addEventListener("council:start", (meeting) => {
      if (this.#state.phase !== "idle") return;
      const moves = this.#roster.map(({ agentId, chair }) => ({
        moveId: createMoveId(),
        agentId,
        chair,
      }));
      const pendingMoves = new Map<string, PendingMove>(
        moves.map(({ moveId, agentId, chair }) => [moveId, { agentId, chair }]),
      );
      this.#state = {
        phase: "seating",
        meeting,
        pendingMoves,
        remainingMs: councilSeatingTimeoutMs,
      };
      for (const { moveId, agentId, chair } of moves) {
        if (this.#state.phase !== "seating") break;
        events.dispatchEvent({
          type: "character:move",
          moveId,
          agentId,
          x: chair.x,
          y: chair.y,
          sitOnArrival: true,
        });
      }
      if (this.#state.phase === "seating" && pendingMoves.size === 0) {
        this.#startBriefing(this.#state.meeting);
      }
    });

    const stopSucceeded = events.addEventListener(
      "character:move-succeeded",
      (event) => {
        if (this.#state.phase !== "seating") return;
        const expected = this.#state.pendingMoves.get(event.moveId);
        if (
          !expected ||
          event.agentId !== expected.agentId ||
          !event.sat ||
          event.x !== expected.chair.x ||
          event.y !== expected.chair.y
        ) {
          return;
        }
        this.#state.pendingMoves.delete(event.moveId);
        if (this.#state.pendingMoves.size === 0) {
          this.#startBriefing(this.#state.meeting);
        }
      },
    );

    const stopFailed = events.addEventListener(
      "character:move-failed",
      (event) => {
        if (this.#state.phase !== "seating") return;
        const expected = this.#state.pendingMoves.get(event.moveId);
        if (!expected || event.agentId !== expected.agentId) return;
        this.#endCouncil();
      },
    );

    return () => {
      stopStart();
      stopSucceeded();
      stopFailed();
      if (this.#events === events) this.#events = undefined;
      this.#abortActiveStage();
      this.#state = { phase: "idle" };
    };
  }

  advance(elapsedMs: number): void {
    if (this.#state.phase === "seating") {
      this.#state.remainingMs -= elapsedMs;
      if (this.#state.remainingMs <= 0) {
        this.#endCouncil();
      }
      return;
    }

    if (this.#state.phase === "briefing") {
      if (this.#state.justStarted) {
        // The briefing became visible during this tick's character updates;
        // measure the five-second display starting after this tick.
        this.#state.justStarted = false;
        return;
      }
      this.#state.remainingMs -= elapsedMs;
      if (this.#state.remainingMs <= 0) {
        const { eligibleNews } = this.#state.meeting;
        if (this.#debate && eligibleNews) {
          const cancel = new AbortController();
          const state: DebateState = {
            phase: "debate",
            dialogue: debateTrade(this.#debate, eligibleNews, cancel.signal),
            cancel,
            turn: "waiting",
            remainingMs: 0,
            waitingFor: firstDebateTurn,
          };
          this.#state = state;
          this.#nextLine(state);
        } else {
          this.#endCouncil();
        }
      }
      return;
    }

    if (this.#state.phase === "debate") {
      const debate = this.#state;
      debate.remainingMs -= elapsedMs;
      if (debate.remainingMs > 0) return;
      if (debate.turn === "waiting") {
        debate.cancel.abort();
        this.#showLine(
          debate,
          noTrade(`The Council timed out waiting for ${debate.waitingFor}.`),
        );
      } else if (debate.turn === "speaking") {
        this.#nextLine(debate);
      } else if (debate.handoff && this.#portfolio) {
        this.#startPortfolio(debate.handoff);
      } else {
        this.#endCouncil();
      }
      return;
    }

    const portfolio = this.#state;
    if (portfolio.phase !== "portfolio") return;
    portfolio.remainingMs -= elapsedMs;
    if (portfolio.remainingMs > 0) return;
    switch (portfolio.turn) {
      case "recommending":
        portfolio.cancel.abort();
        this.#showPortfolioLine(
          portfolio,
          tessNoTrade(
            "The Council timed out waiting for Tess's portfolio decision.",
          ),
        );
        break;
      case "recommendation":
        if (portfolio.recommendation)
          this.#startRiskReview(portfolio, portfolio.recommendation);
        else this.#endCouncil();
        break;
      case "reviewing":
        portfolio.cancel.abort();
        this.#showVerdict(
          portfolio,
          reviewRequired("The Council timed out waiting for Ward."),
        );
        break;
      case "verdict":
        this.#endCouncil();
        break;
    }
  }

  #nextLine(debate: DebateState): void {
    debate.turn = "waiting";
    debate.remainingMs = debateTurnTimeoutMs;
    void debate.dialogue.next().then(
      (next) => {
        if (this.#state !== debate || debate.cancel.signal.aborted) return;
        if (next.done) this.#endCouncil();
        else this.#showLine(debate, next.value);
      },
      () => {
        if (this.#state !== debate || debate.cancel.signal.aborted) return;
        this.#showLine(
          debate,
          noTrade("The Council could not complete the debate."),
        );
      },
    );
  }

  #showLine(
    debate: DebateState,
    { agentId, text, closesDebate, nextTurn, handoff }: DebateLine,
  ): void {
    debate.turn = closesDebate ? "closing" : "speaking";
    debate.handoff = handoff;
    debate.waitingFor = nextTurn ?? "the closing outcome";
    debate.remainingMs = councilBriefingDurationMs;
    this.#events?.dispatchEvent({
      type: "character:speak",
      agentId,
      text,
      durationMs: councilBriefingDurationMs,
    });
    if (handoff) this.#onHandoff?.(handoff);
  }

  #startPortfolio(handoff: TradeSignalHandoff): void {
    const options = this.#portfolio;
    if (!options) {
      this.#endCouncil();
      return;
    }
    const cancel = new AbortController();
    const { selectedWallet } = options;
    const accountId = selectedWallet.current().accountId.trim();
    const portfolio: PortfolioState = {
      phase: "portfolio",
      cancel,
      stopWalletWatch: () => {},
      turn: "recommending",
      remainingMs: debateTurnTimeoutMs,
    };
    this.#state = portfolio;
    // Keep the original wallet binding through Tess's speech and Ward's verdict.
    portfolio.stopWalletWatch = selectedWallet.subscribe(() => {
      if (
        cancel.signal.aborted ||
        selectedWallet.current().accountId.trim() === accountId
      )
        return;
      cancel.abort();
      if (portfolio.turn === "recommending") {
        this.#showPortfolioLine(
          portfolio,
          tessNoTrade(
            "The selected wallet changed during Tess's portfolio review.",
          ),
        );
      } else if (portfolio.turn === "reviewing") {
        this.#showVerdict(portfolio, reviewRequired(walletChanged));
      }
    });
    void recommendTrade(options, accountId, handoff, cancel.signal).then(
      (line) => {
        if (this.#state !== portfolio || portfolio.cancel.signal.aborted) {
          return;
        }
        this.#showPortfolioLine(portfolio, line);
      },
      () => {
        if (this.#state !== portfolio || portfolio.cancel.signal.aborted) {
          return;
        }
        this.#showPortfolioLine(
          portfolio,
          tessNoTrade("Tess could not complete the portfolio recommendation."),
        );
      },
    );
  }

  #showPortfolioLine(
    portfolio: PortfolioState,
    { agentId, text, recommendation }: PortfolioLine,
  ): void {
    portfolio.turn = "recommendation";
    portfolio.recommendation = recommendation;
    portfolio.remainingMs = councilBriefingDurationMs;
    this.#events?.dispatchEvent({
      type: "character:speak",
      agentId,
      text,
      durationMs: councilBriefingDurationMs,
    });
    if (recommendation) this.#onRecommendation?.(recommendation);
  }

  #startRiskReview(
    portfolio: PortfolioState,
    recommendation: PortfolioRecommendation,
  ): void {
    const options = this.#portfolio;
    if (!options) return;
    const { signal } = portfolio.cancel;
    if (signal.aborted) {
      this.#showVerdict(portfolio, reviewRequired(walletChanged));
      return;
    }
    portfolio.turn = "reviewing";
    portfolio.remainingMs = debateTurnTimeoutMs;
    void reviewRecommendation(
      options.completion,
      options.wardMemory,
      recommendation,
      options.now ?? Date.now,
      signal,
    )
      .catch(() => reviewRequired("Ward could not complete the review."))
      .then((text) => {
        if (this.#state !== portfolio || signal.aborted) return;
        this.#showVerdict(portfolio, text);
      });
  }

  #showVerdict(portfolio: PortfolioState, text: string): void {
    portfolio.turn = "verdict";
    portfolio.remainingMs = councilBriefingDurationMs;
    this.#events?.dispatchEvent({
      type: "character:speak",
      agentId: "ward",
      text,
      durationMs: councilBriefingDurationMs,
    });
  }

  #startBriefing(meeting: CouncilStart): void {
    this.#state = {
      phase: "briefing",
      meeting,
      remainingMs: councilBriefingDurationMs,
      justStarted: true,
    };
    this.#events?.dispatchEvent({
      type: "character:speak",
      agentId: this.#brieferAgentId,
      text: meeting.headlines,
      durationMs: councilBriefingDurationMs,
    });
  }

  #abortActiveStage(): void {
    if (this.#state.phase === "portfolio") this.#state.stopWalletWatch();
    if (this.#state.phase === "debate" || this.#state.phase === "portfolio") {
      this.#state.cancel.abort();
    }
  }

  #endCouncil(): void {
    this.#abortActiveStage();
    this.#state = { phase: "idle" };
    this.#events?.dispatchEvent({ type: "council:end" });
  }
}
