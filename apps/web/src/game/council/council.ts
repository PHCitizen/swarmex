import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../app-event";
import type { ReadonlyCouncilMemory } from "../../settings/council-memory";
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
import {
  reviewRecommendationWithOutcome,
  reviewRequired,
  type WardReviewOutcome,
} from "./risk-review";
import {
  type DebateLine,
  type DebateOptions,
  debateTrade,
  firstDebateTurn,
  noTrade,
  type TradeSignalHandoff,
} from "./trade-debate";
import type { WardSwapSession } from "./ward-swap";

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
  accountId: string;
  cancel: AbortController;
  stopWalletWatch: () => void;
  turn: "recommending" | "recommendation" | "reviewing" | "verdict";
  remainingMs: number;
  recommendation?: PortfolioRecommendation;
  wardSession?: WardSwapSession;
};

type WalletCouncilOptions = PortfolioManagerOptions &
  Readonly<{
    selectedWallet: SelectedWallet;
    wardMemory?: ReadonlyCouncilMemory;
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
  onWardReview?: (review: WardReviewOutcome) => void;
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
  readonly #onWardReview: ((review: WardReviewOutcome) => void) | undefined;
  #events: Pick<AppEvent, "addEventListener" | "dispatchEvent"> | undefined;
  #state: CouncilState = { phase: "idle" };

  constructor({
    roster,
    brieferAgentId,
    debate,
    portfolio,
    onHandoff,
    onRecommendation,
    onWardReview,
  }: CouncilOptions) {
    this.#debate = debate;
    this.#portfolio = portfolio;
    this.#onHandoff = onHandoff;
    this.#onRecommendation = onRecommendation;
    this.#onWardReview = onWardReview;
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
      case "reviewing": {
        const liveQuote = portfolio.wardSession?.liveQuote();
        portfolio.cancel.abort();
        portfolio.wardSession?.close();
        const reason = "The Council timed out waiting for Ward.";
        this.#showVerdict(portfolio, {
          accountId: portfolio.accountId,
          verdict: "REVIEW_REQUIRED",
          rationale: reason,
          text: reviewRequired(reason),
          ...(liveQuote ? { quote: liveQuote } : {}),
        });
        break;
      }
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
    this.#speak(agentId, text);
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
      accountId,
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
        this.#showVerdict(portfolio, {
          accountId: portfolio.accountId,
          verdict: "REVIEW_REQUIRED",
          rationale: walletChanged,
          text: reviewRequired(walletChanged),
        });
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
    this.#speak(agentId, text);
    if (recommendation) this.#onRecommendation?.(recommendation);
  }

  #startRiskReview(
    portfolio: PortfolioState,
    recommendation: PortfolioRecommendation,
  ): void {
    const options = this.#portfolio;
    if (!options) return;
    portfolio.turn = "reviewing";
    portfolio.remainingMs = debateTurnTimeoutMs;
    const { signal } = portfolio.cancel;
    if (signal.aborted) {
      this.#showVerdict(portfolio, {
        accountId: portfolio.accountId,
        verdict: "REVIEW_REQUIRED",
        rationale: walletChanged,
        text: reviewRequired(walletChanged),
      });
      return;
    }
    void reviewRecommendationWithOutcome(
      options.completion,
      options.wardMemory,
      recommendation,
      portfolio.accountId,
      options.quoteSwap,
      options.now ?? Date.now,
      signal,
      (session) => {
        if (this.#state === portfolio && portfolio.turn === "reviewing") {
          portfolio.wardSession = session;
        }
      },
    )
      .catch((): WardReviewOutcome => {
        const reason = "Ward could not complete the review.";
        return {
          accountId: portfolio.accountId,
          verdict: "REVIEW_REQUIRED",
          rationale: reason,
          text: reviewRequired(reason),
        };
      })
      .then((outcome) => {
        if (
          this.#state !== portfolio ||
          signal.aborted ||
          portfolio.turn !== "reviewing"
        ) {
          return;
        }
        this.#showVerdict(portfolio, outcome);
      });
  }

  #showVerdict(portfolio: PortfolioState, outcome: WardReviewOutcome): void {
    if (portfolio.turn !== "reviewing") return;
    portfolio.turn = "verdict";
    portfolio.remainingMs = councilBriefingDurationMs;
    this.#speak("ward", outcome.text);
    this.#onWardReview?.(outcome);
  }

  #startBriefing(meeting: CouncilStart): void {
    this.#state = {
      phase: "briefing",
      meeting,
      remainingMs: councilBriefingDurationMs,
      justStarted: true,
    };
    this.#speak(this.#brieferAgentId, meeting.headlines);
  }

  #speak(agentId: string, text: string): void {
    this.#events?.dispatchEvent({
      type: "character:speak",
      agentId,
      text,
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
