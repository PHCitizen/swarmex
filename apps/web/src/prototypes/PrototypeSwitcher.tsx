import { useEffect } from "react";

export const VARIANTS = [
  { key: "A", name: "Swap desk" },
  { key: "B", name: "Bot workbench" },
  { key: "C", name: "Guided flow" },
] as const;

export type VariantKey = (typeof VARIANTS)[number]["key"];

export function PrototypeSwitcher({
  current,
  onChange,
}: {
  current: VariantKey;
  onChange: (variant: VariantKey) => void;
}) {
  const index = VARIANTS.findIndex((v) => v.key === current);
  function cycle(delta: number) {
    onChange(VARIANTS[(index + delta + VARIANTS.length) % VARIANTS.length].key);
  }
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    function handleKey(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, [contenteditable]")
      )
        return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        onChange(
          VARIANTS[
            (index + (event.key === "ArrowLeft" ? -1 : 1) + VARIANTS.length) %
              VARIANTS.length
          ].key,
        );
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [index, onChange]);

  if (!import.meta.env.DEV) return null;
  return (
    <nav className="prototype-switcher" aria-label="Prototype layouts">
      <button
        type="button"
        onClick={() => cycle(-1)}
        aria-label="Previous layout"
      >
        ←
      </button>
      <span>
        PROTOTYPE · {current} / {VARIANTS[index].name}
      </span>
      <button type="button" onClick={() => cycle(1)} aria-label="Next layout">
        →
      </button>
    </nav>
  );
}
