import {
  BACKGROUND_CONTEXT as context,
  withAbortSignal,
} from "@earendil-works/chord/context";
import type { Message, Model } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { createModels, createProvider } from "@earendil-works/pi-ai/models";
import {
  type Conversation,
  type ConversationId,
  createRegistry,
  type EntryRecord,
  Harness,
  type Registry,
} from "@earendil-works/pi-durable";
import { IndexedDbStorage } from "@earendil-works/pi-durable/storage/indexeddb";
import type { Events } from "@swarmex/events";
import {
  type CoinGeckoReviewToolHandler,
  createAgentTools,
} from "../agent-tools";
import type {
  CoinGeckoReview,
  CoinGeckoReviewRun,
} from "../agents/coingecko/review";
import {
  formatReviewResult,
  type ReviewResult,
  resolveReview,
} from "../agents/coingecko/review-result";
import { createCoinGeckoReviewer } from "../agents/coingecko/reviewer";
import type { AppEvent } from "../app-event";
import {
  type CompletionSettings,
  completionProviderUrl,
  isCompleteSettings,
} from "../completion-settings/settings";
import type { SwapSession } from "../swap/swap-session";
import { createChatSwapHandler } from "./swap/swap-tools";

type Request = Extract<Events, { type: "chat:completion-request" }>;
type MessageInput = Request["messages"][number];

export type BrowserCompletionRuntimeOptions = Readonly<{
  events: Pick<AppEvent, "addEventListener" | "dispatchEvent">;
  settings: () => CompletionSettings;
  swap?: SwapSession;
  coingeckoReview?: CoinGeckoReview;
}>;

const providerId = "openai-compatible";

const proxyFetch: typeof fetch = async (input, init) => {
  if (input instanceof Request) {
    const request = new Request(input, init);
    return proxyFetch(request.url, {
      method: request.method,
      headers: request.headers,
      signal: request.signal,
      body: request.body ? await request.arrayBuffer() : undefined,
    });
  }

  const headers = new Headers(init?.headers);
  headers.set("x-swarmex-proxy", "1");
  return fetch(
    `/api/provider-proxy?${new URLSearchParams({ url: String(input) })}`,
    { ...init, headers },
  );
};

function modelFor(
  settings: CompletionSettings,
  baseUrl: string,
): Model<"openai-completions"> {
  return {
    id: settings.model,
    name: settings.model,
    provider: providerId,
    api: "openai-completions",
    baseUrl,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 16_384,
    maxTokens: 1_024,
    compat: {
      supportsDeveloperRole: false,
      supportsStore: false,
      maxTokensField: "max_tokens",
    },
  };
}

function inputFrom(messages: readonly MessageInput[]): string {
  const input = messages.filter(({ role }) => role !== "system");
  if (input.length === 1 && input[0]?.role === "user") {
    return input[0].content;
  }
  return input.map(({ role, content }) => `${role}: ${content}`).join("\n\n");
}

function instructionsFrom(
  messages: readonly MessageInput[],
): string | undefined {
  const instructions = messages
    .filter(({ role }) => role === "system")
    .map(({ content }) => content)
    .join("\n\n");
  return instructions || undefined;
}

function answerText(entry: EntryRecord | undefined): string {
  const assistant = entry?.model?.find(
    (message): message is Extract<Message, { role: "assistant" }> =>
      message.role === "assistant",
  );
  if (!assistant) return "";
  return assistant.content
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("")
    .trim();
}

function actionFrom(request: Request) {
  return request.sessionId.startsWith("council-guide:")
    ? request.intent
    : undefined;
}

class Runtime {
  readonly models = createModels();
  readonly swapTools;
  readonly reviewTools;
  readonly reviewer;
  #authorized:
    | {
        conversationId: ConversationId;
        delegate?: CoinGeckoReviewToolHandler;
        used: boolean;
      }
    | undefined;
  readonly #conversations = new Map<string, Promise<Conversation>>();
  #harness: Harness | undefined;
  #apiKey = "";
  #queue: Promise<unknown> = Promise.resolve();

  constructor(
    readonly storage: IndexedDbStorage,
    readonly settings: CompletionSettings,
    readonly baseUrl: string,
    registry: Registry,
    swap?: SwapSession,
  ) {
    this.reviewer = createCoinGeckoReviewer(registry);
    const authorize = (conversationId: ConversationId) => {
      const turn = this.#authorized;
      if (!turn || turn.conversationId !== conversationId || turn.used) {
        throw new Error(
          "This tool needs a new, explicit request in the current chat turn.",
        );
      }
      turn.used = true;
    };
    this.swapTools = swap
      ? createAgentTools({ swap: createChatSwapHandler(swap) }, authorize)
      : undefined;
    this.reviewTools = createAgentTools(
      {
        coingeckoReview: (args, api, context) => {
          const delegate = this.#authorized?.delegate;
          if (!delegate) throw new Error("No wallet review is authorized.");
          return delegate(args, api, context);
        },
      },
      authorize,
    );
    const api = openAICompletionsApi();
    this.models.setProvider(
      createProvider<"openai-completions">({
        id: providerId,
        baseUrl,
        auth: {
          apiKey: {
            name: "Completion settings",
            resolve: async () => ({ auth: { apiKey: this.#apiKey } }),
          },
        },
        models: [modelFor(settings, baseUrl)],
        api: {
          stream: (model, transcript, options) =>
            api.stream(model, transcript, { ...options, fetch: proxyFetch }),
          streamSimple: (model, transcript, options) =>
            api.streamSimple(model, transcript, {
              ...options,
              fetch: proxyFetch,
            }),
        },
      }),
    );
  }

  attach(harness: Harness): void {
    this.#harness = harness;
  }

  /** Runs one call at a time so a newer key cannot affect a call in progress. */
  run(
    request: Request,
    apiKey: string,
    review?: { wallet: CoinGeckoReviewRun; signal: AbortSignal },
  ): Promise<string> {
    const result = this.#queue.then(async () => {
      this.#apiKey = apiKey;
      if (!review) return this.complete(request);

      review.signal.throwIfAborted();
      // Preserve wallet/market errors before contacting the provider.
      const report = await review.wallet.run();
      let validated: ReviewResult | undefined;
      const delegate: CoinGeckoReviewToolHandler = async (_, api, context) => {
        validated = await this.reviewer.review(
          report,
          review.wallet,
          api,
          context,
        );
        return JSON.stringify(validated);
      };
      const fallback = await this.complete(request, {
        delegate,
        signal: review.signal,
      }).then(
        () =>
          ({
            status: "incomplete",
            reason: "The Council guide did not delegate to the reviewer.",
          }) as const,
        () =>
          ({
            status: "failed",
            reason: "The Council guide could not complete delegation.",
          }) as const,
      );
      review.wallet.assertCurrent();
      return formatReviewResult(validated ?? resolveReview(report, fallback));
    });
    this.#queue = result.catch(() => {});
    return result;
  }

  async complete(
    request: Request,
    review?: { delegate: CoinGeckoReviewToolHandler; signal: AbortSignal },
  ): Promise<string> {
    const harness = this.#harness;
    if (!harness) throw new Error("Completion runtime is not ready.");
    if (!isCompleteSettings(this.settings)) {
      throw new Error("Completion settings are incomplete.");
    }

    const action = actionFrom(request);
    const tools =
      action === "coingecko-review"
        ? this.reviewTools
        : action === "swap"
          ? this.swapTools
          : undefined;
    if (action && !tools) throw new Error("This chat action is not available.");
    const conversation = await this.#conversation(harness, request, tools);
    const input = review
      ? "Review my selected wallet with CoinGecko."
      : inputFrom(request.messages);
    if (!input) throw new Error("A completion request needs a message.");

    if (tools)
      this.#authorized = {
        conversationId: conversation.id,
        delegate: review?.delegate,
        used: false,
      };
    const turnContext = review
      ? withAbortSignal(review.signal, context)
      : context;
    try {
      review?.signal.throwIfAborted();
      const submission = await conversation.submit(
        { type: "input", content: input, whenBusy: "followUp" },
        turnContext,
      );
      const settled = await submission.wait(turnContext);
      if (settled.status !== "done") {
        throw new Error("The provider did not complete the request.");
      }

      const page = await conversation.entries(
        { minEntryId: settled.answer, maxEntryId: settled.answer },
        1,
        undefined,
        context,
      );
      const text = answerText(page.items[0]);
      if (!text) throw new Error("The provider returned an empty answer.");
      return text;
    } finally {
      this.#authorized = undefined;
      // Cancelling the wait is not enough; stop parent work and its owned child
      // before another queued completion can change the provider key.
      if (review?.signal.aborted) await conversation.abort(context);
    }
  }

  async close(): Promise<void> {
    await this.#harness?.close(context);
  }

  #conversation(
    harness: Harness,
    request: Request,
    tools?: NonNullable<ReturnType<typeof createAgentTools>>,
  ): Promise<Conversation> {
    // Tool grants and their results never become part of later Council turns.
    const existing = !tools && this.#conversations.get(request.sessionId);
    if (existing) return existing;

    const instructions = instructionsFrom(request.messages);
    const created = harness
      .createConversation(
        {
          ownership: { kind: "ownerless" },
          agent: {
            model: { provider: providerId, modelId: this.settings.model },
            extensions: tools ? [tools] : [],
            ...(instructions ? { instructions } : {}),
          },
        },
        context,
      )
      .catch((error: unknown) => {
        if (!tools) this.#conversations.delete(request.sessionId);
        throw error;
      });
    if (!tools) this.#conversations.set(request.sessionId, created);
    return created;
  }
}

async function openRuntime(
  settings: CompletionSettings,
  baseUrl: string,
  fingerprint: string,
  swap?: SwapSession,
): Promise<Runtime> {
  if (!navigator.locks) {
    throw new Error("Open this page on localhost or HTTPS to use storage.");
  }

  const lockName = `swarmex-council-completion:${fingerprint}`;
  const storageName = `swarmex-council-completion:${fingerprint}`;

  return new Promise<Runtime>((resolve, reject) => {
    void navigator.locks
      .request(lockName, { ifAvailable: true }, async (lock) => {
        if (!lock) {
          reject(
            new Error(
              "This completion provider is already open in another tab.",
            ),
          );
          return;
        }

        // Ask the browser not to evict conversations under storage pressure.
        void navigator.storage?.persist?.().catch(() => false);

        let storage: IndexedDbStorage | undefined;
        try {
          storage = await IndexedDbStorage.open(storageName);
          const registry = createRegistry();
          const runtime = new Runtime(
            storage,
            settings,
            baseUrl,
            registry,
            swap,
          );
          if (runtime.swapTools) registry.install(runtime.swapTools);
          if (runtime.reviewTools) registry.install(runtime.reviewTools);
          registry.install(runtime.reviewer.extension);
          const harness = await Harness.open(
            storage,
            { models: runtime.models, registry },
            context,
          );
          runtime.attach(harness);
          harness.resume();
          resolve(runtime);

          // Keep the cross-tab lock until the runtime closes.
          await harness.closed;
        } catch (error) {
          if (storage) await storage.close(context);
          reject(error);
        }
      })
      .catch(reject);
  });
}

function redact(message: string, apiKey: string): string {
  return apiKey ? message.split(apiKey).join("[redacted]") : message;
}

export function startBrowserCompletionRuntime({
  events,
  settings,
  swap,
  coingeckoReview,
}: BrowserCompletionRuntimeOptions): () => void {
  let disposed = false;
  const runtimes = new Map<string, Promise<Runtime>>();

  function getRuntime(
    snapshot: CompletionSettings,
    baseUrl: string,
  ): Promise<Runtime> {
    const key = JSON.stringify([baseUrl, snapshot.model]);
    const existing = runtimes.get(key);
    if (existing) return existing;

    const runtime = openRuntime(snapshot, baseUrl, key, swap).catch(
      (error: unknown) => {
        runtimes.delete(key);
        throw error;
      },
    );
    runtimes.set(key, runtime);
    return runtime;
  }

  function fail(request: Request, message: string): void {
    if (disposed) return;
    events.dispatchEvent({
      type: "chat:completion-failed",
      requestId: request.requestId,
      sessionId: request.sessionId,
      message,
    });
  }

  async function handle(request: Request): Promise<void> {
    const snapshot = settings();
    if (!isCompleteSettings(snapshot)) {
      fail(request, "Completion settings are incomplete.");
      return;
    }

    let baseUrl: string;
    try {
      baseUrl = completionProviderUrl(snapshot);
    } catch {
      fail(request, "Completion settings are invalid.");
      return;
    }

    let review: { wallet: CoinGeckoReviewRun; signal: AbortSignal } | undefined;
    try {
      if (actionFrom(request) === "coingecko-review") {
        if (!coingeckoReview)
          throw new Error("CoinGecko review is not available.");
        const wallet = coingeckoReview.open();
        // Settle before the default outer chat timeout, retaining local SELLs.
        review = {
          wallet,
          signal: AbortSignal.any([wallet.signal, AbortSignal.timeout(55_000)]),
        };
      }
      const runtime = await getRuntime(snapshot, baseUrl);
      if (disposed) return;
      const text = await runtime.run(request, snapshot.apiKey, review);
      if (disposed) return;
      review?.wallet.assertCurrent();
      events.dispatchEvent({
        type: "chat:completion-succeeded",
        requestId: request.requestId,
        sessionId: request.sessionId,
        text,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Completion request failed.";
      fail(request, redact(message, snapshot.apiKey));
    } finally {
      review?.wallet.close();
    }
  }

  const stop = events.addEventListener("chat:completion-request", (request) => {
    void handle(request);
  });

  return () => {
    if (disposed) return;
    disposed = true;
    stop();
    for (const runtime of runtimes.values()) {
      void runtime.then(
        (value) => value.close(),
        () => {},
      );
    }
    runtimes.clear();
  };
}
