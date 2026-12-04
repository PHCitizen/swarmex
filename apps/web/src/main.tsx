import { lazy, StrictMode, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { startBrowserCompletionRuntime } from "./chat/browser-completion-runtime";
import { CompletionSettingsStore } from "./completion-settings/settings";
import { mountDemo } from "./demo-session";
import { mountBuilding } from "./game/building/mount-building";
import { EventChatCompletion } from "./game/completion/event-chat-completion";
import { SyntheticEventFeed } from "./game/events/event-feed";
import { SettingsControl } from "./settings/settings-control";
import { SigningSession } from "./swap-settings/signing-session";
import "./style.css";

const DevDebugger = import.meta.env.DEV
  ? lazy(async () => {
      await import("./debugger/style.css");
      const { EventDebugger } = await import("./debugger/event-debugger");
      return { default: EventDebugger };
    })
  : null;

function App() {
  const host = useRef<HTMLElement>(null);
  const showObstacles = useRef(false);
  const [feed] = useState(() => new SyntheticEventFeed());
  const [completionSettings] = useState(() => new CompletionSettingsStore());
  const [signing] = useState(() => new SigningSession());
  const [runDemo, setRunDemo] = useState<(() => boolean) | null>(null);

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;

    const completion = new EventChatCompletion(feed);
    const stopRuntime = startBrowserCompletionRuntime({
      events: feed,
      settings: () => completionSettings.current(),
    });
    const disposeDemo = mountDemo(
      feed,
      (game, onReady) =>
        mountBuilding(
          parent,
          game,
          onReady,
          import.meta.env.DEV ? () => showObstacles.current : undefined,
        ),
      (run) => {
        if (import.meta.env.DEV) setRunDemo(() => run);
      },
      undefined,
      completion,
    );

    return () => {
      disposeDemo();
      stopRuntime();
      completion.close();
      setRunDemo(null);
    };
  }, [feed, completionSettings]);

  return (
    <main>
      <div className="app-controls">
        {DevDebugger && (
          <Suspense fallback={null}>
            <DevDebugger
              signing={signing}
              feed={feed}
              runDemo={runDemo}
              onShowObstacles={(show) => {
                showObstacles.current = show;
              }}
            />
          </Suspense>
        )}
        <SettingsControl store={completionSettings} signing={signing} />
      </div>
      <section className="floor" aria-label="Building floor" ref={host} />
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
