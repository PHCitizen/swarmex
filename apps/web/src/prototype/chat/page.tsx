import type {
  Conversation,
  ConversationView,
  LiveState,
} from "@earendil-works/pi-durable";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { codexModels, connect, send, stop } from "./runtime";
import "./style.css";

type Chat = { conversation: Conversation; view: ConversationView };

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function ChatPanel({ chat, number }: { chat: Chat; number: number }) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const transcript = useRef<HTMLDivElement>(null);
  const { conversation, view } = chat;
  const live = view.docs["pi.live"] as LiveState | undefined;
  const busy = Boolean(live?.run);
  const failure = live?.runFailure;
  const partial = live?.generation?.message?.content
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("");

  // biome-ignore lint/correctness/useExhaustiveDependencies: Scroll when the watched transcript changes.
  useEffect(() => {
    const panel = transcript.current;
    if (panel) panel.scrollTop = panel.scrollHeight;
  }, [view]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy || pending) return;
    setPending(true);
    setError("");
    try {
      await send(conversation, text);
      setDraft("");
    } catch (error) {
      setError(errorText(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="chat" aria-label={`Chat ${number}`}>
      <header>
        <h2>Chat {number}</h2>
        <output>{busy ? "Running" : failure ? "Stopped" : "Idle"}</output>
      </header>
      <div className="transcript" ref={transcript}>
        {view.before && <small>Showing recent messages.</small>}
        {view.entries.flatMap((entry) =>
          (entry.model ?? []).map((message, index) => {
            if (message.role !== "user" && message.role !== "assistant")
              return null;
            const text =
              typeof message.content === "string"
                ? message.content
                : message.content
                    .flatMap((part) =>
                      part.type === "text" ? [part.text] : [],
                    )
                    .join("");
            return (
              text && (
                <p key={`${entry.id}:${index}`}>
                  <strong>{message.role === "user" ? "You" : "Pi"}</strong>{" "}
                  {text}
                </p>
              )
            );
          }),
        )}
        {partial && (
          <p>
            <strong>Pi</strong> {partial}
          </p>
        )}
        {live?.generation?.retry && (
          <p>Retrying: {live.generation.retry.error}</p>
        )}
        {failure && (
          <output>
            {failure.reason}
            {failure.detail ? `: ${failure.detail}` : ""}
          </output>
        )}
      </div>
      <form onSubmit={submit}>
        <textarea
          aria-label={`Message for Chat ${number}`}
          placeholder="Write a message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" disabled={!draft.trim() || busy || pending}>
          Send
        </button>
        <button
          type="button"
          disabled={!busy}
          onClick={() =>
            void stop(conversation).catch((error) => setError(errorText(error)))
          }
        >
          Stop
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function App() {
  const [kind, setKind] = useState<"compatible" | "codex">("compatible");
  const [opening, setOpening] = useState(false);
  const [connectionLabel, setConnectionLabel] = useState("");
  const [addChat, setAddChat] = useState<(() => Promise<void>) | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [error, setError] = useState("");

  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (opening) return;
    const form = new FormData(event.currentTarget);
    const modelId = String(form.get("model")).trim();
    const key = String(form.get("key")).trim();
    const host = String(form.get("host") ?? "").trim();
    if (!modelId || !key) return setError("Enter a model and credential.");
    setError("");
    setOpening(true);
    setConnectionLabel(
      kind === "codex" ? `OpenAI Codex · ${modelId}` : `${host} · ${modelId}`,
    );
    void connect(
      kind === "codex" ? { kind, modelId, key } : { kind, modelId, key, host },
      {
        update(conversation, view) {
          setChats((current) =>
            current.some((chat) => chat.conversation.id === conversation.id)
              ? current.map((chat) =>
                  chat.conversation.id === conversation.id
                    ? { conversation, view }
                    : chat,
                )
              : [...current, { conversation, view }],
          );
        },
        ready(add) {
          setAddChat(() => add);
        },
      },
    ).catch((error) => {
      setError(errorText(error));
      setOpening(false);
      setAddChat(null);
      setChats([]);
    });
  }

  return (
    <main>
      <h1>
        Parallel Chat <small>Prototype</small>
      </h1>
      <p>
        Can independent Pi conversations stream at the same time and pick up
        after a reload? Open two chats, send to both, then reload and reconnect
        with the same settings.
      </p>
      {error && <p role="alert">{error}</p>}
      {addChat ? (
        <>
          <div className="toolbar">
            <span>
              {connectionLabel} ·{" "}
              {
                chats.filter(
                  ({ view }) =>
                    (view.docs["pi.live"] as LiveState | undefined)?.run,
                ).length
              }{" "}
              running
            </span>
            <button
              type="button"
              onClick={() =>
                void addChat().catch((error) => setError(errorText(error)))
              }
            >
              New chat
            </button>
            <button type="button" onClick={() => location.reload()}>
              Change connection
            </button>
          </div>
          {chats.length === 0 && (
            <p>
              No chats yet. Select <strong>New chat</strong> to start.
            </p>
          )}
          <div className="chats">
            {chats.map((chat, index) => (
              <ChatPanel
                key={chat.conversation.id}
                chat={chat}
                number={index + 1}
              />
            ))}
          </div>
        </>
      ) : (
        <form className="connection" onSubmit={open}>
          <label>
            Provider
            <select
              value={kind}
              onChange={(event) =>
                setKind(event.target.value === "codex" ? "codex" : "compatible")
              }
              disabled={opening}
            >
              <option value="compatible">OpenAI-compatible</option>
              <option value="codex">OpenAI Codex</option>
            </select>
          </label>
          {kind === "compatible" ? (
            <>
              <label>
                API base URL or Chat Completions endpoint{" "}
                <input
                  name="host"
                  type="url"
                  placeholder="https://example.com/v1"
                  required
                />
              </label>
              <label>
                Model ID{" "}
                <input name="model" placeholder="your-model" required />
              </label>
            </>
          ) : (
            <label>
              Model
              <select name="model">
                {codexModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {kind === "codex" ? "Codex OAuth access token" : "API key"}
            <input
              key={kind}
              name="key"
              type="password"
              autoComplete="off"
              required
            />
          </label>
          <button type="submit" disabled={opening}>
            {opening ? "Opening…" : "Open chats"}
          </button>
        </form>
      )}
      <p>
        <small>
          Requests go through the local proxy. The provider must be listed in
          apps/proxy/config.json. Codex requires an existing OAuth access token,
          not an OpenAI API key. Chats are saved in IndexedDB per endpoint and
          model; credentials are kept in memory only. Nothing runs while the
          page is closed.
        </small>
      </p>
    </main>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
