import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../app-event";
import type {
  ChatCompletion,
  ChatCompletionOptions,
  ChatMessage,
  WardSwapToolHandler,
} from "./chat-completion";
import { createCompletionRequestId } from "./completion-request-id";

type Pending = Readonly<{
  sessionId: string;
  resolve: (text: string) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  wardSwap?: WardSwapToolHandler;
}>;

export type EventChatCompletionOptions = Readonly<{
  timeoutMs?: number;
  createRequestId?: () => string;
}>;

const defaultTimeoutMs = 60_000;

export class EventChatCompletion implements ChatCompletion {
  readonly #events: Pick<AppEvent, "addEventListener" | "dispatchEvent">;
  readonly #timeoutMs: number;
  readonly #createRequestId: () => string;
  readonly #pending = new Map<string, Pending>();
  readonly #unsubscribe: readonly (() => void)[];
  #disposed = false;

  constructor(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
    {
      timeoutMs = defaultTimeoutMs,
      createRequestId = createCompletionRequestId,
    }: EventChatCompletionOptions = {},
  ) {
    this.#events = events;
    this.#timeoutMs = timeoutMs;
    this.#createRequestId = createRequestId;
    this.#unsubscribe = [
      events.addEventListener("chat:completion-succeeded", (event) =>
        this.#settle(event, event.text),
      ),
      events.addEventListener("chat:completion-failed", (event) =>
        this.#settle(event, new Error(event.message)),
      ),
      events.addEventListener("chat:ward-quote-request", (event) => {
        void this.#handleWardQuote(event);
      }),
    ];
  }

  async createChatCompletion(
    messages: readonly ChatMessage[],
    {
      sessionId,
      agentId,
      intent,
      councilQuestion,
      councilDialogueOffset,
      wardSwap,
    }: ChatCompletionOptions,
  ): Promise<string> {
    if (this.#disposed) {
      return Promise.reject(new Error("Chat completion is closed."));
    }

    const requestId = this.#createRequestId();
    const request: Events = {
      type: "chat:completion-request",
      requestId,
      sessionId,
      ...(intent ? { intent } : {}),
      ...(councilQuestion ? { councilQuestion } : {}),
      ...(councilDialogueOffset === undefined ? {} : { councilDialogueOffset }),
      ...(wardSwap ? { wardReview: true as const } : {}),
      messages: messages.map(({ role, content }) => ({ role, content })),
    };

    if (agentId) {
      this.#events.dispatchEvent({
        type: "character:thinking",
        agentId,
        requestId,
        active: true,
      });
    }
    try {
      return await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => {
          if (!this.#pending.delete(requestId)) return;
          reject(new Error("Chat completion timed out."));
        }, this.#timeoutMs);

        this.#pending.set(requestId, {
          sessionId,
          resolve,
          reject,
          timer,
          wardSwap,
        });
        if (!this.#events.dispatchEvent(request)) {
          this.#pending.delete(requestId);
          clearTimeout(timer);
          reject(new Error("Chat completion could not be requested."));
        }
      });
    } finally {
      if (agentId) {
        this.#events.dispatchEvent({
          type: "character:thinking",
          agentId,
          requestId,
          active: false,
        });
      }
    }
  }

  close(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const stop of this.#unsubscribe) stop();

    const error = new Error("Chat completion is closed.");
    for (const pending of this.#pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.#pending.clear();
  }

  #failWardQuote(
    event: Extract<Events, { type: "chat:ward-quote-request" }>,
    message: string,
  ): void {
    if (this.#disposed) return;
    this.#events.dispatchEvent({
      type: "chat:ward-quote-failed",
      requestId: event.requestId,
      quoteRequestId: event.quoteRequestId,
      sessionId: event.sessionId,
      message,
    });
  }

  async #handleWardQuote(
    event: Extract<Events, { type: "chat:ward-quote-request" }>,
  ): Promise<void> {
    const pending = this.#pending.get(event.requestId);
    if (
      !pending ||
      pending.sessionId !== event.sessionId ||
      !pending.wardSwap
    ) {
      this.#failWardQuote(event, "Ward review is no longer active.");
      return;
    }

    try {
      const output = await pending.wardSwap({
        from: event.from,
        to: event.to,
        amount: event.amount,
      });
      if (this.#disposed) return;
      if (this.#pending.get(event.requestId) !== pending) {
        this.#failWardQuote(event, "Ward review is no longer active.");
        return;
      }
      this.#events.dispatchEvent({
        type: "chat:ward-quote-succeeded",
        requestId: event.requestId,
        quoteRequestId: event.quoteRequestId,
        sessionId: event.sessionId,
        output,
      });
    } catch (error) {
      this.#failWardQuote(
        event,
        error instanceof Error ? error.message : "Ward quote failed.",
      );
    }
  }

  #settle(
    event: Extract<
      Events,
      { type: "chat:completion-succeeded" | "chat:completion-failed" }
    >,
    outcome: string | Error,
  ): void {
    const pending = this.#pending.get(event.requestId);
    if (!pending || pending.sessionId !== event.sessionId) return;

    this.#pending.delete(event.requestId);
    clearTimeout(pending.timer);
    if (outcome instanceof Error) pending.reject(outcome);
    else pending.resolve(outcome);
  }
}
