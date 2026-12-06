import type { Events } from "@swarmex/events";
import { councilChairs, floorSize } from "../game/building/building";
import { createMoveId } from "../game/character/move-id";
import { characterRoster } from "../game/game";

type Field = Readonly<{ name: string; label: string; initial: string }> &
  (
    | { kind: "text" | "checkbox" }
    | { kind: "number"; max: number }
    | { kind: "select"; options: typeof characterRoster }
  );

type CommandEventType = Exclude<
  Events["type"],
  | "council:end"
  | "character:move-succeeded"
  | "character:move-failed"
  | "character:thinking"
  | "chat:completion-request"
  | "chat:completion-succeeded"
  | "chat:completion-failed"
  | "chat:ward-quote-request"
  | "chat:ward-quote-succeeded"
  | "chat:ward-quote-failed"
  | "news:added"
  | "news:delivered"
  | "news:item"
  | "market:requested"
>;

export type EventDraft = Readonly<Record<string, string>>;

export type EventControl<T extends Events = Events> = Readonly<{
  type: T["type"];
  label: string;
  fields: readonly Field[];
  event: (draft: EventDraft) => T;
}>;

const character = {
  kind: "select",
  name: "agentId",
  label: "Character",
  initial: characterRoster[0].agentId,
  options: characterRoster,
} satisfies Field;

const controls = {
  "council:start": {
    type: "council:start",
    label: "Council Start",
    fields: [
      { kind: "text", name: "headlines", label: "Headlines", initial: "" },
    ],
    event: ({ headlines }) => ({ type: "council:start", headlines }),
  },
  "character:speak": {
    type: "character:speak",
    label: "Character Speak",
    fields: [
      character,
      { kind: "text", name: "text", label: "Speech text", initial: "" },
    ],
    event: ({ agentId, text }) => ({ type: "character:speak", agentId, text }),
  },
  "character:move": {
    type: "character:move",
    label: "Character Move",
    fields: [
      character,
      {
        kind: "number",
        name: "x",
        label: "Destination X",
        initial: String(councilChairs.Orin.x),
        max: floorSize.width - 1,
      },
      {
        kind: "number",
        name: "y",
        label: "Destination Y",
        initial: String(councilChairs.Orin.y),
        max: floorSize.height - 1,
      },
      {
        kind: "checkbox",
        name: "sitOnArrival",
        label: "Sit on arrival",
        initial: "false",
      },
    ],
    event: ({ agentId, x, y, sitOnArrival }) => ({
      type: "character:move",
      moveId: createMoveId(),
      agentId,
      x: Number(x),
      y: Number(y),
      sitOnArrival: sitOnArrival === "true",
    }),
  },
} satisfies {
  [K in CommandEventType]: EventControl<Extract<Events, { type: K }>>;
};

export const eventControls: readonly EventControl[] = Object.values(controls);

export function buildEvent(
  control: EventControl,
  draft: EventDraft,
): Events | null {
  const values: Record<string, string> = {};
  for (const field of control.fields) {
    const value = draft[field.name] ?? field.initial;
    switch (field.kind) {
      case "text":
        if (!value.trim()) return null;
        break;
      case "select":
        if (!field.options.some(({ agentId }) => agentId === value))
          return null;
        break;
      case "number": {
        const coordinate = Number(value);
        if (
          !value.trim() ||
          !Number.isInteger(coordinate) ||
          coordinate < 0 ||
          coordinate > field.max
        ) {
          return null;
        }
        break;
      }
      case "checkbox":
        if (value !== "true" && value !== "false") return null;
        break;
    }
    values[field.name] = value;
  }
  return control.event(values);
}
