// Throwaway prototype: one Pi Durable harness, many independent conversations.
import { BACKGROUND_CONTEXT as context } from "@earendil-works/chord/context";
import type { Model } from "@earendil-works/pi-ai";
import { openAICodexResponsesApi } from "@earendil-works/pi-ai/api/openai-codex-responses.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { createModels, createProvider } from "@earendil-works/pi-ai/models";
import { openaiCodexProvider } from "@earendil-works/pi-ai/providers/openai-codex";
import {
  type Conversation,
  type ConversationView,
  type Cursor,
  createRegistry,
  defineExtension,
  defineTool,
  Harness,
} from "@earendil-works/pi-durable";
import { IndexedDbStorage } from "@earendil-works/pi-durable/storage/indexeddb";

export const codexModels = openaiCodexProvider().getModels();

const dice = defineExtension({
  name: "dice",
  tools: [
    defineTool({
      name: "roll_dice",
      description:
        "Roll one six-sided die and return a random integer from 1 to 6.",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: async () => ({
        output: [
          { type: "text", text: String(1 + Math.floor(Math.random() * 6)) },
        ],
      }),
    }),
  ],
});

type Connection =
  | { kind: "codex"; modelId: string; key: string }
  | { kind: "compatible"; modelId: string; key: string; host: string };

type Callbacks = {
  update: (conversation: Conversation, view: ConversationView) => void;
  ready: (addChat: () => Promise<void>) => void;
};

function selectModel(connection: Connection) {
  if (connection.kind === "codex") {
    const model = codexModels.find(({ id }) => id === connection.modelId);
    if (!model) throw new Error("Select a Codex model.");
    return model;
  }

  const host = new URL(connection.host);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(host.hostname);
  if (
    (host.protocol !== "https:" && !(local && host.protocol === "http:")) ||
    host.username ||
    host.password ||
    host.search ||
    host.hash
  ) {
    throw new Error(
      "Use an HTTPS API base URL (or HTTP loopback) without credentials, query, or fragment.",
    );
  }
  return {
    id: connection.modelId,
    name: connection.modelId,
    provider: "openai-compatible",
    api: "openai-completions",
    // Pi appends this path itself; accept a pasted full endpoint as well as a base URL.
    baseUrl: host.href.replace(/\/+$/, "").replace(/\/chat\/completions$/, ""),
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 16_384,
    maxTokens: 2_048,
    compat: {
      supportsDeveloperRole: false,
      supportsStore: false,
      maxTokensField: "max_tokens",
    },
  } satisfies Model<"openai-completions">;
}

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

export async function connect(connection: Connection, callbacks: Callbacks) {
  if (!navigator.locks)
    throw new Error(
      "Open this page on localhost or HTTPS to use browser storage.",
    );
  const model = selectModel(connection);
  const api =
    connection.kind === "codex"
      ? openAICodexResponsesApi()
      : openAICompletionsApi();
  // Both adapters accept a custom fetch; Codex must use HTTP SSE, not WebSocket.
  const transport = {
    fetch: proxyFetch,
    ...(connection.kind === "codex" ? { transport: "sse" as const } : {}),
  };
  const models = createModels();
  models.setProvider(
    createProvider<"openai-completions" | "openai-codex-responses">({
      id: model.provider,
      baseUrl: model.baseUrl,
      auth: {
        apiKey: {
          name: "Prototype credential",
          resolve: async () => ({ auth: { apiKey: connection.key } }),
        },
      },
      models: [model],
      api: {
        stream: (target, transcript, options) =>
          api.stream(target, transcript, { ...options, ...transport }),
        streamSimple: (target, transcript, options) =>
          api.streamSimple(target, transcript, { ...options, ...transport }),
      },
    }),
  );

  // Ask the browser not to evict chat storage under pressure. A denial still
  // leaves IndexedDB available for normal reload recovery.
  void navigator.storage?.persist?.().catch(() => false);

  // Never resume a conversation against a different endpoint or model.
  const name = `swarmex-chat-prototype:${JSON.stringify([model.provider, model.baseUrl, model.id])}`;
  await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
    if (!lock)
      throw new Error("This connection is already open in another tab.");
    const storage = await IndexedDbStorage.open(name);
    let harness: Harness | undefined;
    try {
      const registry = createRegistry();
      registry.install(dice);
      const session = await Harness.open(
        storage,
        { models, registry },
        context,
      );
      harness = session;
      async function watch(conversation: Conversation) {
        const watch = await conversation.watch(context);
        callbacks.update(conversation, watch.value);
        watch.start(async (call) => {
          if (call.kind === "value") callbacks.update(conversation, call.value);
        });
      }
      async function addChat() {
        const conversation = await session.createConversation(
          {
            ownership: { kind: "ownerless" },
            agent: { model: { provider: model.provider, modelId: model.id } },
          },
          context,
        );
        await watch(conversation);
      }

      let cursor: Cursor | undefined;
      do {
        const page = await storage.scanConversations({}, 50, cursor, context);
        for (const { id } of page.items) {
          const conversation = await session.conversation(id, context);
          if (conversation) await watch(conversation);
        }
        cursor = page.next;
      } while (cursor !== undefined);

      callbacks.ready(addChat);
      session.resume();
      const end = await session.closed;
      if (end.kind === "failed") throw end.error;
    } finally {
      if (harness) await harness.close(context);
      else await storage.close(context);
    }
  });
}

export async function send(conversation: Conversation, content: string) {
  await conversation.submit(
    { type: "input", content, whenBusy: "reject" },
    context,
  );
}

export async function stop(conversation: Conversation) {
  await conversation.abort(context);
}
