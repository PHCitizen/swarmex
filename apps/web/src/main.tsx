import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { mountDemo } from "./demo-session";
import { SyntheticEventFeed } from "./game/event-feed";
import { mountBuilding } from "./game/mount-building";
import "./style.css";

function App() {
  const host = useRef<HTMLElement>(null);
  const [readyFeed, setReadyFeed] = useState<SyntheticEventFeed | null>(null);

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const feed = new SyntheticEventFeed();
    return mountDemo(
      feed,
      (game, onReady) => mountBuilding(parent, game, onReady),
      () => setReadyFeed(feed),
    );
  }, []);

  return (
    <main>
      <button
        type="button"
        disabled={!readyFeed}
        onClick={() => {
          if (readyFeed?.dispatchEvent({ type: "council:start" })) {
            setReadyFeed(null);
          }
        }}
      >
        Run Demo
      </button>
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
