import type { AppEvent } from "../../app-event";
import type { Position } from "../building/building";
import { createMoveId } from "../character/move-id";

export const councilSeatingTimeoutMs = 30_000;
export const councilBriefingDurationMs = 5_000;

export type CouncilMember = Readonly<{
  agentId: string;
  chair: Position;
}>;

export type CouncilOptions = Readonly<{
  roster: readonly CouncilMember[];
  brieferAgentId: string;
}>;

type PendingMove = Readonly<{
  agentId: string;
  chair: Position;
}>;

type CouncilState =
  | { phase: "idle" }
  | {
      phase: "seating";
      headlines: string;
      pendingMoves: Map<string, PendingMove>;
      remainingMs: number;
    }
  | {
      phase: "briefing";
      remainingMs: number;
      justStarted: boolean;
    };

/**
 * Coordinates a Council gathering across the event bus from `council:start`
 * through per-gathering seating verification, the five-second briefing speech,
 * and `council:end`.
 */
export class Council {
  readonly #roster: readonly CouncilMember[];
  readonly #brieferAgentId: string;
  #events: Pick<AppEvent, "addEventListener" | "dispatchEvent"> | undefined;
  #state: CouncilState = { phase: "idle" };

  constructor({ roster, brieferAgentId }: CouncilOptions) {
    this.#roster = roster;
    this.#brieferAgentId = brieferAgentId;
  }

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    this.#events = events;

    const stopStart = events.addEventListener(
      "council:start",
      ({ headlines }) => {
        if (this.#state.phase !== "idle") return;
        const moves = this.#roster.map(({ agentId, chair }) => ({
          moveId: createMoveId(),
          agentId,
          chair,
        }));
        const pendingMoves = new Map<string, PendingMove>(
          moves.map(({ moveId, agentId, chair }) => [
            moveId,
            { agentId, chair },
          ]),
        );
        this.#state = {
          phase: "seating",
          headlines,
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
          this.#startBriefing(this.#state.headlines);
        }
      },
    );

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
          this.#startBriefing(this.#state.headlines);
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
        this.#endCouncil();
      }
    }
  }

  #startBriefing(headlines: string): void {
    this.#state = {
      phase: "briefing",
      remainingMs: councilBriefingDurationMs,
      justStarted: true,
    };
    this.#events?.dispatchEvent({
      type: "character:speak",
      agentId: this.#brieferAgentId,
      text: headlines,
      durationMs: councilBriefingDurationMs,
    });
  }

  #endCouncil(): void {
    this.#state = { phase: "idle" };
    this.#events?.dispatchEvent({ type: "council:end" });
  }
}
