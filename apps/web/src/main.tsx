import { lazy, StrictMode, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { startBrowserCompletionRuntime } from "./chat/browser-completion-runtime";
import { CompletionSettingsControl } from "./completion-settings/completion-settings";
import { CompletionSettingsStore } from "./completion-settings/settings";
import { EventDebugger } from "./debugger/event-debugger";
import { mountDemo } from "./demo-session";
import { mountBuilding } from "./game/building/mount-building";
import { EventChatCompletion } from "./game/completion/event-chat-completion";
import { SyntheticEventFeed } from "./game/events/event-feed";
import "./style.css";

if (import.meta.env.DEV) void import("./debugger/style.css");

function App() {
  const host = useRef<HTMLElement>(null);
  const showObstacles = useRef(false);
  const [feed] = useState(() => new SyntheticEventFeed());
  const [completionSettings] = useState(() => new CompletionSettingsStore());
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
        {import.meta.env.DEV && (
          <EventDebugger
            feed={feed}
            runDemo={runDemo}
            onShowObstacles={(show) => {
              showObstacles.current = show;
            }}
          />
        )}
        <CompletionSettingsControl store={completionSettings} />
      </div>
      <section className="floor" aria-label="Building floor" ref={host} />
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

const isSwapPrototype =
  window.location.pathname.replace(/\/$/, "") === "/prototype/saucerswap";
const SaucerSwapPrototype = lazy(
  () => import("./prototypes/saucerswap/SaucerSwapPrototype"),
);

createRoot(root).render(
  <StrictMode>
    {isSwapPrototype ? (
      <Suspense fallback={<p>Loading SaucerSwap prototype…</p>}>
        <SaucerSwapPrototype />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
