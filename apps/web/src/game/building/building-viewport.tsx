import { type RefObject, useEffect, useRef } from "react";
import {
  type FloorView,
  fitFloor,
  fittedFloorView,
  panFloor,
  zoomFloor,
} from "./floor-view";

const zoomStep = 1.25;
const keyboardPan = new Map([
  ["ArrowLeft", { x: 0.1, y: 0 }],
  ["ArrowRight", { x: -0.1, y: 0 }],
  ["ArrowUp", { x: 0, y: 0.1 }],
  ["ArrowDown", { x: 0, y: -0.1 }],
]);

export function BuildingViewport({
  host,
  view,
}: {
  host: RefObject<HTMLElement | null>;
  view: RefObject<FloorView>;
}) {
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const floor = host.current;
    if (!floor) return;
    const onWheel = (event: WheelEvent) => {
      // Trackpad pinch arrives as Ctrl+wheel in some browsers.
      if (event.metaKey) return;
      const { deltaMode, deltaY } = event;
      if (!deltaY) return;
      event.preventDefault();
      const rect = floor.getBoundingClientRect();
      const fit = fitFloor(rect);
      if (!fit.scale) return;
      const anchor = {
        x: (event.clientX - rect.left - fit.x) / fit.width,
        y: (event.clientY - rect.top - fit.y) / fit.height,
      };
      const pixels = deltaMode === 1 ? 16 : deltaMode === 2 ? rect.height : 1;
      view.current = zoomFloor(
        view.current,
        Math.exp(-deltaY * pixels * 0.002),
        anchor,
      );
    };
    floor.addEventListener("wheel", onWheel, { passive: false });
    return () => floor.removeEventListener("wheel", onWheel);
  }, [host, view]);

  return (
    <section
      aria-label="Building floor"
      className="floor"
      ref={host}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: The floor is a keyboard-operated pan and zoom surface.
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        const fit = fitFloor(event.currentTarget.getBoundingClientRect());
        if (!fit.scale) return;
        const delta = {
          x: (event.clientX - start.x) / fit.width,
          y: (event.clientY - start.y) / fit.height,
        };
        drag.current = { id: start.id, x: event.clientX, y: event.clientY };
        view.current = panFloor(view.current, delta);
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.id === event.pointerId) drag.current = null;
      }}
      onKeyDown={(event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const delta = keyboardPan.get(event.key);
        if (delta) {
          view.current = panFloor(view.current, delta);
        } else if (
          event.key === "+" ||
          event.key === "=" ||
          event.key === "-"
        ) {
          const factor = event.key === "-" ? 1 / zoomStep : zoomStep;
          view.current = zoomFloor(view.current, factor);
        } else if (event.key === "0") {
          view.current = fittedFloorView;
        } else {
          return;
        }
        event.preventDefault();
      }}
    />
  );
}
