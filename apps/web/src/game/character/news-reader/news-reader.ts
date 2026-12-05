import type { AppEvent } from "../../../app-event";
import { councilChairs, newsReaderOffice } from "../../building/building";
import { planFloorTrip } from "../../building/building-navigation";
import { Character } from "../character";

export const newsReaderAgentId = "mira";
const bed = newsReaderOffice.bedPosition;

export class NewsReader {
  readonly #character = new Character(
    "Mira",
    newsReaderAgentId,
    bed,
    planFloorTrip(bed, councilChairs.Mira),
  );
  #configured: boolean;

  constructor(private readonly isCompletionConfigured: () => boolean) {
    this.#configured = isCompletionConfigured();
  }

  get state() {
    const state = this.#character.state;
    if (
      !this.#configured &&
      this.#atBed &&
      state.activity !== "walking" &&
      state.speech === null
    ) {
      return { ...state, activity: "sleeping" as const };
    }
    return state;
  }

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    return this.#character.connect(events);
  }

  advance(elapsedMs: number): void {
    this.#configured = this.isCompletionConfigured();
    if (!this.#configured && !this.#atBed) {
      this.#character.walkWhenIdle(bed);
    }
    this.#character.advance(elapsedMs);
  }

  get #atBed(): boolean {
    const { x, y } = this.#character.state.position;
    return x === bed.x && y === bed.y;
  }
}
