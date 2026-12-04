import { Check } from "@sinclair/typebox/value";
import { type Events, eventValidation } from "@swarmex/events";
import { AppEvent } from "../../app-event";

export class SyntheticEventFeed extends AppEvent {
  #ready = false;

  start(): void {
    this.#ready = true;
  }

  stop(): void {
    this.#ready = false;
  }

  override dispatchEvent(event: Events): boolean {
    return (
      this.#ready && Check(eventValidation, event) && super.dispatchEvent(event)
    );
  }
}
