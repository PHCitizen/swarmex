import type { Events } from "@swarmex/events";
import { type AppEvent, waitForEvent } from "../../app-event";
import type { Position } from "../building/building";
import type { ChatCompletion } from "../completion/chat-completion";

export type CouncilJokeMember = Readonly<{
  agentId: string;
  chair: Position;
  isSeated: () => boolean;
}>;

type CouncilJokeOptions = Readonly<{
  events: Pick<AppEvent, "addEventListener" | "dispatchEvent">;
  roster: readonly CouncilJokeMember[];
  completion: ChatCompletion;
  random?: () => number;
}>;

type MoveResult = Extract<
  Events,
  { type: "character:move-succeeded" | "character:move-failed" }
>;

const jokePrompt = "Tell the Council Room a short joke.";

export function registerCouncilJoke({
  events,
  roster,
  completion,
  random = Math.random,
}: CouncilJokeOptions): () => void {
  if (roster.length === 0) return () => {};

  let disposed = false;
  let active = false;
  let seating:
    | { agentId: string; moveId?: string; controller: AbortController }
    | undefined;
  const pendingSeatMoves = new Map<string, string>();

  async function tellJoke(member: CouncilJokeMember): Promise<void> {
    const { agentId, chair } = member;
    active = true;
    try {
      if (!member.isSeated()) {
        const wait = {
          agentId,
          moveId: pendingSeatMoves.get(agentId),
          controller: new AbortController(),
        };
        seating = wait;
        await waitForEvent(
          events,
          "character:move-succeeded",
          (event) =>
            event.agentId === agentId &&
            event.moveId === wait.moveId &&
            event.sat &&
            event.x === chair.x &&
            event.y === chair.y,
          { signal: wait.controller.signal },
        );
        seating = undefined;
        if (disposed) return;
      }

      const text = await completion.createChatCompletion(
        [{ role: "user", content: jokePrompt }],
        { sessionId: agentId },
      );
      if (disposed) return;
      events.dispatchEvent({ type: "character:speak", agentId, text });
    } catch {
      // Failed seating or completion leaves the script unchanged.
    } finally {
      seating = undefined;
      active = false;
    }
  }

  const stopCouncilStart = events.addEventListener("council:start", () => {
    if (disposed || active) return;
    const index = Math.min(
      roster.length - 1,
      Math.max(0, Math.floor(random() * roster.length)),
    );
    const member = roster[index];
    if (member) void tellJoke(member);
  });

  const stopMove = events.addEventListener("character:move", (event) => {
    const member = roster.find(
      ({ agentId, chair }) =>
        event.agentId === agentId &&
        event.sitOnArrival === true &&
        event.x === chair.x &&
        event.y === chair.y,
    );
    if (!member) return;
    pendingSeatMoves.set(member.agentId, event.moveId);
    if (seating?.agentId === member.agentId) seating.moveId = event.moveId;
  });

  function settleMove(event: MoveResult): void {
    if (pendingSeatMoves.get(event.agentId) === event.moveId) {
      pendingSeatMoves.delete(event.agentId);
    }
    if (
      event.type === "character:move-failed" &&
      seating?.agentId === event.agentId &&
      seating.moveId === event.moveId
    ) {
      seating.controller.abort();
    }
  }

  const stopSucceeded = events.addEventListener(
    "character:move-succeeded",
    settleMove,
  );
  const stopFailed = events.addEventListener(
    "character:move-failed",
    settleMove,
  );

  return () => {
    disposed = true;
    seating?.controller.abort();
    stopCouncilStart();
    stopMove();
    stopSucceeded();
    stopFailed();
  };
}
