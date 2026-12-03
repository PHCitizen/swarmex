import { StrictMode, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Game } from "./game/game";
import { mountBuilding } from "./game/mount-building";
import "./style.css";

function App() {
  const host = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!host.current) return;
    return mountBuilding(host.current, new Game());
  }, []);

  return (
    <main>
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
