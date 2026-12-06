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
  formatCouncilHeadlines,
  parseNewsReviewResponse,
  selectEligibleNews,
} from "./news-review";

export const newsReaderAgentId = "mira";
const debounceMs = 3_000;
const defaultCooldownMs = 30_000;
const bed = newsReaderOffice.bedPosition;
const desk = newsReaderOffice.deskPosition;

type CharacterTask = {
  type: "character";
  action: CharacterQueuedAction;
  started: boolean;
};

type CouncilStart = Extract<Events, { type: "council:start" }>;

type PickupTask = {
  type: "pickup";
  phase:
    | "pending"
    | "collecting"
    | "cancelled"
    | "returning"
    | "reviewing"
    | "awaiting-council"
    | "council";
  debounceRemainingMs: number;
  batch: readonly MailboxItem[];
  meeting?: CouncilStart;
  stopDelivery?: () => void;
};

type CouncilTask = {
  type: "council";
  seatMove?: CharacterQueuedAction;
  started: boolean;
  ended: boolean;
};

type NewsReaderTask = CharacterTask | PickupTask | CouncilTask;

type ActiveCouncil =
  | {
      kind: "pickup";
      task: PickupTask;
      headlines: string;
      seatMoveRequested: boolean;
      briefed: boolean;
    }
  | {
      kind: "external";
      task: CouncilTask;
      headlines: string;
      seatMoveRequested: boolean;
      briefed: boolean;
    };

export type NewsReaderOptions = Readonly<{
  isCompletionConfigured: () => boolean;
  mailbox?: Mailbox;
  completion?: ChatCompletion;
  cooldownMs?: () => number;
}>;

function isSeatMove(
  action: Extract<Events, { type: "character:move" }>,
): boolean {
  return (
    action.sitOnArrival === true &&
    action.x === councilChairs.Mira.x &&
    action.y === councilChairs.Mira.y
  );
}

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
  readonly #cooldownMs: () => number;
  readonly #queue: NewsReaderTask[] = [];
  #configured: boolean;
  #cooldownRemainingMs = 0;
  #pendingMailCheck = false;
  #events: Pick<AppEvent, "addEventListener" | "dispatchEvent"> | undefined;
  #generation = 0;
  #activeCouncil: ActiveCouncil | undefined;

  constructor({
    isCompletionConfigured,
    mailbox = new Mailbox(),
    completion,
    cooldownMs = () => defaultCooldownMs,
  }: NewsReaderOptions) {
    this.#isCompletionConfigured = isCompletionConfigured;
    this.#mailbox = mailbox;
    this.#completion = completion;
    this.#cooldownMs = cooldownMs;
    this.#configured = isCompletionConfigured();
  }

  get state() {
    const state = this.#character.state;
    if (
      this.#shouldSleep &&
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

    const stopMove = events.addEventListener("character:move", (action) => {
      if (action.agentId !== newsReaderAgentId) return;
      const council = this.#activeCouncil;
      if (council && !council.seatMoveRequested && isSeatMove(action)) {
        council.seatMoveRequested = true;
        if (council.kind === "pickup") {
          this.#character.enqueue(action);
        } else {
          council.task.seatMove = action;
        }
        return;
      }
      this.#queue.push({ type: "character", action, started: false });
    });

    const stopSpeak = events.addEventListener("character:speak", (action) => {
      if (action.agentId !== newsReaderAgentId) return;
      const council = this.#activeCouncil;
      if (
        council &&
        !council.briefed &&
        action.durationMs !== undefined &&
        action.text === council.headlines
      ) {
        council.briefed = true;
        this.#character.enqueue(action);
        return;
      }
      this.#queue.push({ type: "character", action, started: false });
    });

    const stopCouncilStart = events.addEventListener(
      "council:start",
      ({ headlines }) => {
        if (this.#activeCouncil) return;
        this.#cooldownRemainingMs = 0;
        this.#deferPendingPickups();
        const task: CouncilTask = {
          type: "council",
          started: false,
          ended: false,
        };
        this.#activeCouncil = {
          kind: "external",
          task,
          headlines,
          seatMoveRequested: false,
          briefed: false,
        };
        this.#queue.push(task);
      },
    );

    const stopCouncilEnd = events.addEventListener("council:end", () => {
      const active = this.#activeCouncil;
      this.#activeCouncil = undefined;
      if (!active) return;

      let startsFollowupCouncil = false;
      if (active.kind === "pickup") {
        if (active.briefed) {
          this.#completePickup(active.task);
        } else {
          this.#failPickup(active.task);
        }
      } else {
        active.task.ended = true;
        const head = this.#queue[0];
        if (
          head?.type === "pickup" &&
          head.phase === "awaiting-council" &&
          head.meeting
        ) {
          this.#startPickupCouncil(head, head.meeting);
          startsFollowupCouncil = true;
        }
      }

      if (!startsFollowupCouncil) {
        this.#enterCooldown();
      }
    });

    const stopDelivered = events.addEventListener("news:delivered", () => {
      // Deliveries while unconfigured, in a meeting, or cooling down stay in the Mailbox.
      // Deliveries during active collection reset the debounce via the temporary subscription.
      if (this.#activeCouncil || this.#cooldownRemainingMs > 0) {
        this.#pendingMailCheck = true;
        return;
      }
      if (this.#configured && !this.#isCollecting) {
        this.#enqueuePickup();
      }
    });

    return () => {
      if (this.#generation === generation) this.#generation += 1;
      this.#teardownTasks();
      this.#activeCouncil = undefined;
      this.#cooldownRemainingMs = 0;
      this.#pendingMailCheck = false;
      if (this.#events === events) this.#events = undefined;
      stopDelivered();
      stopCouncilEnd();
      stopCouncilStart();
      stopSpeak();
      stopMove();
      detachEmitter();
    };
  }

  advance(elapsedMs: number): void {
    const wasConfigured = this.#configured;
    this.#configured = this.#isCompletionConfigured();
    if (!wasConfigured && this.#configured && this.#mailbox.hasUnread()) {
      if (this.#activeCouncil || this.#cooldownRemainingMs > 0) {
        this.#pendingMailCheck = true;
      } else if (!this.#hasPendingPickup()) {
        this.#enqueuePickup();
      }
    }

    if (this.#cooldownRemainingMs > 0) {
      this.#cooldownRemainingMs = Math.min(
        this.#cooldownRemainingMs,
        this.#readCooldownMs(),
      );
      if (this.#cooldownRemainingMs === 0) {
        this.#wakeFromCooldown();
      } else {
        const cooldownStep = Math.min(elapsedMs, this.#cooldownRemainingMs);
        this.#cooldownRemainingMs -= cooldownStep;
        this.#advanceTasks(cooldownStep);
        const remainingMs = elapsedMs - cooldownStep;
        if (this.#cooldownRemainingMs === 0) {
          this.#wakeFromCooldown();
          if (remainingMs > 0 || this.#queue[0]?.type === "pickup") {
            this.#advanceTasks(remainingMs);
          }
        }
        return;
      }
    }

    this.#advanceTasks(elapsedMs);
  }

  get #shouldSleep(): boolean {
    return !this.#configured || this.#cooldownRemainingMs > 0;
  }

  #readCooldownMs(): number {
    const ms = this.#cooldownMs();
    return Number.isFinite(ms) && ms > 0 ? ms : 0;
  }

  #deferPendingPickups(): void {
    for (let i = this.#queue.length - 1; i >= 0; i--) {
      const task = this.#queue[i];
      if (task.type === "pickup" && task.phase === "pending") {
        this.#queue.splice(i, 1);
        this.#pendingMailCheck = true;
      }
    }
  }

  #enterCooldown(): void {
    const cooldownMs = this.#readCooldownMs();
    if (cooldownMs === 0) {
      this.#cooldownRemainingMs = 0;
      this.#wakeFromCooldown();
      return;
    }
    this.#cooldownRemainingMs = cooldownMs;
    this.#deferPendingPickups();
  }

  #wakeFromCooldown(): void {
    if (!this.#configured || !this.#pendingMailCheck) return;
    this.#pendingMailCheck = false;
    if (this.#mailbox.hasUnread() && !this.#hasPendingPickup()) {
      this.#enqueuePickup();
    }
  }

  #advanceTasks(elapsedMs: number): void {
    while (this.#queue.length > 0) {
      const task = this.#queue[0];
      const done =
        task.type === "character"
          ? this.#advanceCharacterTask(task, elapsedMs)
          : task.type === "council"
            ? this.#advanceCouncilTask(task, elapsedMs)
            : this.#advancePickup(task, elapsedMs);
      if (!done) return;
    }

    if (this.#shouldSleep && !this.#atBed && this.#character.idle) {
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

  #waitUntilCharacterIdle(elapsedMs: number): boolean {
    if (this.#character.idle) return true;
    this.#character.advance(elapsedMs);
    return false;
  }

  #advanceCharacterTask(task: CharacterTask, elapsedMs: number): boolean {
    if (!task.started) {
      if (!this.#waitUntilCharacterIdle(elapsedMs)) return false;
      task.started = true;
      this.#character.enqueue(task.action);
    }
    this.#character.advance(elapsedMs);
    if (!this.#character.idle) return false;
    this.#queue.shift();
    return false;
  }

  #advanceCouncilTask(task: CouncilTask, elapsedMs: number): boolean {
    if (!task.started) {
      if (task.ended) {
        this.#queue.shift();
        return true;
      }
      if (!this.#waitUntilCharacterIdle(elapsedMs)) return false;
      task.started = true;
      if (task.seatMove) this.#character.enqueue(task.seatMove);
    }
    this.#character.advance(elapsedMs);
    if (task.ended && this.#character.idle) {
      this.#queue.shift();
      return true;
    }
    return false;
  }

  #advancePickup(task: PickupTask, elapsedMs: number): boolean {
    if (task.phase === "pending") {
      if (!this.#waitUntilCharacterIdle(elapsedMs)) return false;
      if (!this.#configured || !this.#mailbox.hasUnread()) {
        this.#completePickup(task);
        return true;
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
          return true;
        }
        return false;
      }
      if (this.#character.idle && task.debounceRemainingMs === 0) {
        task.stopDelivery?.();
        task.stopDelivery = undefined;
        task.batch = this.#mailbox.takeAll();
        if (task.batch.length === 0) {
          this.#completePickup(task);
          return true;
        }
        task.phase = "returning";
        this.#character.enqueue({ type: "character:move", ...desk });
      }
      return false;
    }

    if (task.phase === "cancelled") {
      this.#character.advance(elapsedMs);
      if (!this.#character.idle) return false;
      this.#completePickup(task);
      return true;
    }

    if (task.phase === "returning") {
      this.#character.advance(elapsedMs);
      if (this.#character.idle) {
        if (!this.#configured || !this.#completion) {
          this.#failPickup(task);
          return true;
        }
        task.phase = "reviewing";
        this.#requestReview(task, this.#completion);
      }
      return false;
    }

    if (task.phase === "council") {
      this.#character.advance(elapsedMs);
    }

    return false;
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
          if (result.status === "qualifying") {
            const meeting: CouncilStart = {
              type: "council:start",
              headlines: formatCouncilHeadlines(result.qualifyingHeadlines),
              eligibleNews: selectEligibleNews(
                task.batch,
                result.qualifyingHeadlines,
              ),
            };
            if (!this.#events) {
              this.#failPickup(task);
              return;
            }
            if (this.#activeCouncil) {
              task.phase = "awaiting-council";
              task.meeting = meeting;
              return;
            }
            this.#startPickupCouncil(task, meeting);
            return;
          }
          this.#completePickup(task);
        },
        () => {
          if (this.#generation !== generation || this.#queue[0] !== task)
            return;
          this.#failPickup(task);
        },
      );
  }

  #startPickupCouncil(task: PickupTask, meeting: CouncilStart): void {
    if (!this.#events) {
      this.#failPickup(task);
      return;
    }
    task.phase = "council";
    task.meeting = undefined;
    this.#activeCouncil = {
      kind: "pickup",
      task,
      headlines: meeting.headlines,
      seatMoveRequested: false,
      briefed: false,
    };
    this.#events.dispatchEvent(meeting);
  }

  #teardownTasks(): void {
    for (let i = this.#queue.length - 1; i >= 0; i--) {
      const task = this.#queue[i];
      if (task.type === "council") {
        task.ended = true;
        this.#queue.splice(i, 1);
        continue;
      }
      if (task.type !== "pickup") continue;
      task.stopDelivery?.();
      task.stopDelivery = undefined;
      if (task.phase === "pending") continue;
      const alreadyBriefed =
        this.#activeCouncil?.kind === "pickup" &&
        this.#activeCouncil.task === task &&
        this.#activeCouncil.briefed;
      if (!alreadyBriefed && task.batch.length > 0) {
        this.#mailbox.prepend(task.batch);
        task.batch = [];
      }
      this.#queue.splice(i, 1);
    }
  }

  #failPickup(task: PickupTask): void {
    this.#mailbox.prepend(task.batch);
    task.batch = [];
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
