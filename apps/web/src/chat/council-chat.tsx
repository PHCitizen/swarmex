import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  type CompletionSettingsStore,
  isCompleteSettings,
} from "../completion-settings/settings";
import type { SwapSession } from "../swap/swap-session";
import { CharacterAvatar } from "./character-avatar";
import type { CouncilChatSession } from "./council-chat-session";
import { ChatSwapPanel } from "./swap/chat-swap-panel";
import "./style.css";

export function CouncilChat({
  session,
  settings,
  swap,
}: {
  session: CouncilChatSession;
  settings: CompletionSettingsStore;
  swap: SwapSession;
}) {
  const view = useSyncExternalStore(session.subscribe, session.current);
  const configuration = useSyncExternalStore(
    settings.subscribe,
    settings.current,
  );
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const ready = isCompleteSettings(configuration);

  useEffect(() => {
    if (open && view.messages.length)
      end.current?.scrollIntoView({ block: "nearest" });
  }, [open, view.messages]);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    launcher.current?.focus();
  }

  return (
    <div className="council-chat">
      <button
        ref={launcher}
        className="council-chat-launcher"
        type="button"
        aria-expanded={open}
        aria-controls="council-chat-panel"
        onClick={() => (open ? close() : setOpen(true))}
      >
        Chat
      </button>
      {open && (
        <aside
          id="council-chat-panel"
          className="council-chat-panel"
          aria-labelledby="council-chat-title"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <header>
            <div>
              <h2 id="council-chat-title">SwarmEx Chat</h2>
            </div>
            <button
              type="button"
              disabled={
                view.pending || (!view.messages.length && !view.dialogue.length)
              }
              onClick={() => {
                session.clear();
                input.current?.focus();
              }}
            >
              Clear chat
            </button>
          </header>
          <div className="council-chat-scroll">
            <section aria-labelledby="council-dialogue-title">
              <h3 id="council-dialogue-title">Recent dialogue</h3>
              {view.dialogue.length === 0 ? (
                <p>No dialogue yet. Council lines will appear here.</p>
              ) : (
                <ol>
                  {view.dialogue.map((line, index) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: A bounded, read-only transcript has no per-line state.
                    <li key={index}>
                      <div className="council-dialogue-speaker">
                        <CharacterAvatar name={line.agentId} />
                        <strong>{line.agentId}</strong>
                      </div>
                      <p>{line.text}</p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section aria-label="Your conversation">
              {view.messages.length === 0 && (
                <>
                  <p>
                    Chat with your orchestrator. Council logs stay available
                    above.
                  </p>
                  <p>
                    Tess manages your portfolio preferences. Ward is your trade
                    bouncer for risk and approval rules.
                  </p>
                  <p>
                    Try “Ask for my approval when outgoing amounts are greater
                    than 1 HBAR.”
                  </p>
                </>
              )}
              <div role="log" aria-label="Chat messages" aria-live="polite">
                {view.messages.map((message, index) => (
                  <article
                    // biome-ignore lint/suspicious/noArrayIndexKey: Messages are append-only.
                    key={index}
                    className={`council-chat-message ${message.role}`}
                  >
                    <strong>
                      {message.role === "user" ? "You" : "Orchestrator"}
                    </strong>
                    <p>{message.content}</p>
                  </article>
                ))}
              </div>
              {view.pending && <output>Orchestrator is thinking…</output>}
              {view.error && (
                <p role="alert">
                  {view.error} You can send your message again.
                </p>
              )}
              <ChatSwapPanel session={swap} />
              <div ref={end} />
            </section>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!ready || view.pending || !question.trim()) return;
              void session.ask(question);
              setQuestion("");
            }}
          >
            {!ready && (
              <p>
                Configure a completion provider and model in Settings to ask
                messages. Dialogue is available without one.
              </p>
            )}
            <textarea
              aria-describedby="council-review-disclosure"
              ref={input}
              id="council-question"
              rows={2}
              value={question}
              placeholder="Chat or update your Council preferences…"
              onChange={(event) => setQuestion(event.target.value)}
            />
            <button
              type="submit"
              disabled={!ready || view.pending || !question.trim()}
            >
              {view.pending ? "Thinking…" : "Send"}
            </button>
          </form>
        </aside>
      )}
    </div>
  );
}
