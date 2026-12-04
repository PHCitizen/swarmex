import { lazy, StrictMode, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { EventDebugger } from "./debugger/event-debugger";
import { mountDemo } from "./demo-session";
import { SyntheticEventFeed } from "./game/event-feed";
import { mountBuilding } from "./game/mount-building";
import "./style.css";

if (import.meta.env.DEV) void import("./debugger/style.css");

function App() {
  const host = useRef<HTMLElement>(null);
  const showObstacles = useRef(false);
  const [feed] = useState(() => new SyntheticEventFeed());
  const [runDemo, setRunDemo] = useState<(() => boolean) | null>(null);

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    return mountDemo(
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
    );
  }, [feed]);

  return (
    <main>
      {import.meta.env.DEV && (
        <EventDebugger
          feed={feed}
          runDemo={runDemo}
          onShowObstacles={(show) => {
            showObstacles.current = show;
          }}
        />
      )}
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
