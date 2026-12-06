import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../app-event";
import type { Position } from "../building/building";

type CharacterAction = Extract<
  Events,
  { type: "character:move" | "character:speak" }
>;
type Move = Extract<Events, { type: "character:move" }>;
export type CharacterQueuedMove = Omit<Move, "agentId" | "moveId"> & {
  moveId?: string;
};
export type CharacterQueuedAction =
  | CharacterQueuedMove
  | Extract<CharacterAction, { type: "character:speak" }>;
type FindPath = (
  start: Position,
  destination: Position,
) => readonly Position[] | null;
const walkingSpeed = 95;
const speechDurationMs = 2_400;

export type CharacterName = "Mira" | "Orin" | "Sable" | "Tess" | "Ward";

type CharacterState = Readonly<{
  name: CharacterName;
  position: Position;
  activity: "idle" | "walking" | "seated";
  speech: string | null;
}>;

export class Character {
  #state: CharacterState;
  readonly #queue: CharacterQueuedAction[] = [];
  #walk: { route: readonly Position[]; waypoint: number } | null = null;
  #speechRemainingMs = 0;
  readonly #thinkingRequests = new Set<string>();
  #emit: ((event: Events) => void) | undefined;

  constructor(
    name: CharacterName,
    private readonly agentId: string,
    position: Position,
    private readonly findPath: FindPath,
  ) {
    this.#state = { name, position, activity: "idle", speech: null };
  }

  get state(): CharacterState {
    if (this.#thinkingRequests.size > 0) {
      return { ...this.#state, speech: "thinking..." };
    }
    return this.#state;
  }

  get idle(): boolean {
    return this.#queue.length === 0;
  }

  attachEmitter(events: Pick<AppEvent, "dispatchEvent">): () => void {
    const emit = (event: Events) => {
      events.dispatchEvent(event);
    };
    this.#emit = emit;
    return () => {
      if (this.#emit === emit) this.#emit = undefined;
    };
  }

  enqueue(action: CharacterQueuedAction): void {
    if (action.type === "character:speak") this.#thinkingRequests.clear();
    const wasEmpty = this.#queue.length === 0;
    this.#queue.push(action);
    if (
      wasEmpty &&
      action.type === "character:speak" &&
      this.#state.speech === null
    ) {
      // Show speech immediately when already idle so synced events match the same frame.
      this.#state = { ...this.#state, speech: action.text };
      this.#speechRemainingMs = action.durationMs ?? speechDurationMs;
    }
  }

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    const detachEmitter = this.attachEmitter(events);
    const enqueue = (event: CharacterAction) => {
      if (event.agentId === this.agentId) this.enqueue(event);
    };
    const stopMoving = events.addEventListener("character:move", enqueue);
    const stopSpeaking = events.addEventListener("character:speak", enqueue);
    const stopThinking = events.addEventListener(
      "character:thinking",
      ({ agentId, requestId, active }) => {
        if (agentId !== this.agentId) return;
        if (active) this.#thinkingRequests.add(requestId);
        else this.#thinkingRequests.delete(requestId);
      },
    );
    return () => {
      stopMoving();
      stopSpeaking();
      stopThinking();
      this.#thinkingRequests.clear();
      detachEmitter();
    };
  }

  walkWhenIdle(destination: Position): void {
    if (this.#queue.length === 0) {
      this.#queue.push({ ...destination, type: "character:move" });
    }
  }

  advance(elapsedMs: number): void {
    const action = this.#queue[0];
    if (!action) return;
    if (action.type === "character:speak") {
      this.#advanceSpeech(action.text, action.durationMs, elapsedMs);
      return;
    }
    const move = action;
    let { position } = this.#state;
    if (!this.#walk) {
      const route = this.findPath(position, move);
      if (!route) {
        this.#queue.shift();
        if (move.moveId !== undefined) {
          this.#emit?.({
            type: "character:move-failed",
            moveId: move.moveId,
            agentId: this.agentId,
          });
        }
        return;
      }
      this.#walk = { route, waypoint: 0 };
    }

    const walk = this.#walk;
    let remaining = (elapsedMs * walkingSpeed) / 1_000;
    while (remaining > 0 && walk.waypoint < walk.route.length) {
      const next = walk.route[walk.waypoint];
      const dx = next.x - position.x;
      const dy = next.y - position.y;
      const distance = Math.hypot(dx, dy);
      if (remaining < distance) {
        position = {
          x: position.x + (dx * remaining) / distance,
          y: position.y + (dy * remaining) / distance,
        };
        break;
      }
      position = next;
      remaining -= distance;
      walk.waypoint++;
    }

    const arrived = walk.waypoint === walk.route.length;
    this.#state = {
      ...this.#state,
      position,
      activity: arrived ? (move.sitOnArrival ? "seated" : "idle") : "walking",
    };
    if (arrived) {
      this.#walk = null;
      this.#queue.shift();
      if (move.moveId !== undefined) {
        this.#emit?.({
          type: "character:move-succeeded",
          moveId: move.moveId,
          agentId: this.agentId,
          x: position.x,
          y: position.y,
          sat: this.#state.activity === "seated",
        });
      }
    }
  }

  #advanceSpeech(
    text: string,
    durationMs: number | undefined,
    elapsedMs: number,
  ): void {
    if (this.#state.speech === null) {
      // Start the display timer when the line first becomes visible.
      this.#state = { ...this.#state, speech: text };
      this.#speechRemainingMs = durationMs ?? speechDurationMs;
      return;
    }
    this.#speechRemainingMs -= elapsedMs;
    if (this.#speechRemainingMs > 0) return;
    this.#state = { ...this.#state, speech: null };
    this.#queue.shift();
  }
}
