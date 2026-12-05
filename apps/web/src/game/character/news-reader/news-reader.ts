import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../../app-event";
import { councilChairs, newsReaderOffice } from "../../building/building";
import { planFloorTrip } from "../../building/building-navigation";
import type { ChatCompletion } from "../../completion/chat-completion";
import { createCompletionRequestId } from "../../completion/completion-request-id";
import { mailboxPosition } from "../../news/city-layout";
import { Mailbox, type MailboxItem } from "../../news/mailbox";
import { Character, type CharacterQueuedAction } from "../character";
import {
  buildNewsReviewMessages,
  parseNewsReviewResponse,
} from "./news-review";

export const newsReaderAgentId = "mira";
const debounceMs = 3_000;
const bed = newsReaderOffice.bedPosition;
const desk = newsReaderOffice.deskPosition;

type CharacterTask = {
  type: "character";
  action: CharacterQueuedAction;
  started: boolean;
};

type PickupTask = {
  type: "pickup";
  phase: "pending" | "collecting" | "cancelled" | "returning" | "reviewing";
  debounceRemainingMs: number;
  batch: readonly MailboxItem[];
  stopDelivery?: () => void;
};

type NewsReaderTask = CharacterTask | PickupTask;

export type NewsReaderOptions = Readonly<{
  isCompletionConfigured: () => boolean;
  mailbox?: Mailbox;
  completion?: ChatCompletion;
}>;

export class NewsReader {
  readonly #character = new Character(
    "Mira",
    newsReaderAgentId,
    bed,
    planFloorTrip(bed, councilChairs.Mira),
  );
  readonly #isCompletionConfigured: () => boolean;
  readonly #mailbox: Mailbox;
  readonly #completion: ChatCompletion | undefined;
  readonly #queue: NewsReaderTask[] = [];
  #configured: boolean;
  #events: Pick<AppEvent, "addEventListener" | "dispatchEvent"> | undefined;
  #generation = 0;

  constructor({
    isCompletionConfigured,
    mailbox = new Mailbox(),
    completion,
  }: NewsReaderOptions) {
    this.#isCompletionConfigured = isCompletionConfigured;
    this.#mailbox = mailbox;
    this.#completion = completion;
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
    const generation = ++this.#generation;
    this.#events = events;
    const detachEmitter = this.#character.attachEmitter(events);
    const enqueueCharacterAction = (
      action: Extract<Events, { type: "character:move" | "character:speak" }>,
    ) => {
      if (action.agentId === newsReaderAgentId) {
        this.#queue.push({ type: "character", action, started: false });
      }
    };
    const stopMove = events.addEventListener(
      "character:move",
      enqueueCharacterAction,
    );
    const stopSpeak = events.addEventListener(
      "character:speak",
      enqueueCharacterAction,
    );
    const stopDelivered = events.addEventListener("news:delivered", () => {
      // Deliveries while unconfigured stay unread in the Mailbox until wake-up.
      // Deliveries during active collection reset the debounce via the temporary subscription.
      if (this.#configured && !this.#isCollecting) {
        this.#enqueuePickup();
      }
    });
    return () => {
      if (this.#generation === generation) this.#generation += 1;
      for (const task of this.#queue) {
        if (task.type === "pickup") {
          task.stopDelivery?.();
          task.stopDelivery = undefined;
        }
      }
      if (this.#events === events) this.#events = undefined;
      stopDelivered();
      stopSpeak();
      stopMove();
      detachEmitter();
    };
  }

  advance(elapsedMs: number): void {
    const wasConfigured = this.#configured;
    this.#configured = this.#isCompletionConfigured();
    if (!wasConfigured && this.#configured && this.#mailbox.hasUnread()) {
      if (!this.#hasPendingPickup()) this.#enqueuePickup();
    }

    while (this.#queue.length > 0) {
      const task = this.#queue[0];
      if (task.type === "character") {
        this.#advanceCharacterTask(task, elapsedMs);
        return;
      }
      if (this.#advancePickup(task, elapsedMs) === "break") return;
    }

    if (!this.#configured && !this.#atBed && this.#character.idle) {
      this.#character.walkWhenIdle(bed);
    }
    this.#character.advance(elapsedMs);
  }

  get #atBed(): boolean {
    const { x, y } = this.#character.state.position;
    return x === bed.x && y === bed.y;
  }

  get #isCollecting(): boolean {
    const head = this.#queue[0];
    return head?.type === "pickup" && head.phase === "collecting";
  }

  #hasPendingPickup(): boolean {
    return this.#queue.some(
      (task) => task.type === "pickup" && task.phase === "pending",
    );
  }

  #enqueuePickup(): void {
    this.#queue.push({
      type: "pickup",
      phase: "pending",
      debounceRemainingMs: 0,
      batch: [],
    });
  }

  #advanceCharacterTask(task: CharacterTask, elapsedMs: number): void {
    if (!task.started) {
      if (!this.#character.idle) {
        this.#character.advance(elapsedMs);
        return;
      }
      task.started = true;
      this.#character.enqueue(task.action);
    }
    this.#character.advance(elapsedMs);
    if (this.#character.idle) this.#queue.shift();
  }

  #advancePickup(task: PickupTask, elapsedMs: number): "continue" | "break" {
    if (task.phase === "pending") {
      if (!this.#character.idle) {
        this.#character.advance(elapsedMs);
        return "break";
      }
      if (!this.#configured || !this.#mailbox.hasUnread()) {
        this.#completePickup(task);
        return "continue";
      }
      task.phase = "collecting";
      task.debounceRemainingMs = debounceMs;
      task.stopDelivery = this.#events?.addEventListener(
        "news:delivered",
        () => {
          task.debounceRemainingMs = debounceMs;
        },
      );
      this.#character.enqueue({
        type: "character:move",
        ...mailboxPosition,
      });
    }

    if (task.phase === "collecting") {
      this.#character.advance(elapsedMs);
      task.debounceRemainingMs = Math.max(
        0,
        task.debounceRemainingMs - elapsedMs,
      );
      if (!this.#configured) {
        task.stopDelivery?.();
        task.stopDelivery = undefined;
        task.phase = "cancelled";
        if (this.#character.idle) {
          this.#completePickup(task);
          return "continue";
        }
        return "break";
      }
      if (this.#character.idle && task.debounceRemainingMs === 0) {
        task.stopDelivery?.();
        task.stopDelivery = undefined;
        task.batch = this.#mailbox.takeAll();
        if (task.batch.length === 0) {
          this.#completePickup(task);
          return "continue";
        }
        task.phase = "returning";
        this.#character.enqueue({ type: "character:move", ...desk });
      }
      return "break";
    }

    if (task.phase === "cancelled") {
      this.#character.advance(elapsedMs);
      if (this.#character.idle) {
        this.#completePickup(task);
        return "continue";
      }
      return "break";
    }

    if (task.phase === "returning") {
      this.#character.advance(elapsedMs);
      if (this.#character.idle) {
        if (!this.#configured || !this.#completion) {
          this.#failPickup(task);
          return "continue";
        }
        task.phase = "reviewing";
        this.#requestReview(task, this.#completion);
      }
      return "break";
    }

    return "break";
  }

  #requestReview(task: PickupTask, completion: ChatCompletion): void {
    const generation = this.#generation;
    const sessionId = `news-reader:${createCompletionRequestId()}`;
    void completion
      .createChatCompletion(buildNewsReviewMessages(task.batch), { sessionId })
      .then(
        (raw) => {
          if (this.#generation !== generation || this.#queue[0] !== task)
            return;
          const result = parseNewsReviewResponse(raw);
          if (result.status === "invalid") {
            this.#failPickup(task);
            return;
          }
          // Ticket 03 will start a Council briefing when result.status === "qualifying".
          this.#completePickup(task);
        },
        () => {
          if (this.#generation !== generation || this.#queue[0] !== task)
            return;
          this.#failPickup(task);
        },
      );
  }

  #failPickup(task: PickupTask): void {
    this.#mailbox.prepend(task.batch);
    this.#completePickup(task);
  }

  #completePickup(task: PickupTask): void {
    task.stopDelivery?.();
    task.stopDelivery = undefined;
    if (this.#queue[0] === task) {
      this.#queue.shift();
    }
  }
}
