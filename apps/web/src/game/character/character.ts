import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../app-event";
import type { Position } from "../building";

type Move = Extract<Events, { type: "character:move" }>;
type FindPath = (
  start: Position,
  destination: Position,
) => readonly Position[] | null;
const walkingSpeed = 95;

export const characterNames = ["Mira", "Orin", "Sable"] as const;
export type CharacterName = (typeof characterNames)[number];

type CharacterState = Readonly<{
  name: CharacterName;
  position: Position;
  activity: "idle" | "walking" | "seated";
}>;

export class Character {
  #state: CharacterState;
  readonly #queue: Move[] = [];
  #walk: { route: readonly Position[]; waypoint: number } | null = null;

  constructor(
    name: CharacterName,
    private readonly agentId: string,
    position: Position,
    private readonly findPath: FindPath,
  ) {
    this.#state = { name, position, activity: "idle" };
  }

  get state(): CharacterState {
    return this.#state;
  }

  connect(events: Pick<AppEvent, "addEventListener">): () => void {
    return events.addEventListener("character:move", (move) => {
      if (move.agentId === this.agentId) this.#queue.push(move);
    });
  }

  advance(elapsedMs: number): void {
    const move = this.#queue[0];
    if (!move) return;
    let { position } = this.#state;
    if (!this.#walk) {
      const route = this.findPath(position, move);
      if (!route) {
        this.#queue.shift();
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
    }
  }
}
