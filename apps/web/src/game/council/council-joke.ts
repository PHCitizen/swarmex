import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../app-event";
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

type Move = Extract<Events, { type: "character:move" }>;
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
  let attempt = 0;
  let active = false;
  let selected: CouncilJokeMember | undefined;
  let waitingForSeating = false;
  let expectedMoveId: string | undefined;
  const latestSeatMoves = new Map<string, string>();
  const completedMoves = new Set<string>();

  function seatMemberFor(event: Move): CouncilJokeMember | undefined {
    return roster.find(
      ({ agentId, chair }) =>
        event.agentId === agentId &&
        event.sitOnArrival === true &&
        event.x === chair.x &&
        event.y === chair.y,
    );
  }

  function clearAttempt(): void {
    active = false;
    selected = undefined;
    waitingForSeating = false;
    expectedMoveId = undefined;
  }

  async function requestJoke(
    requestAttempt: number,
    member: CouncilJokeMember,
  ): Promise<void> {
    try {
      const text = await completion.createChatCompletion(
        [{ role: "user", content: jokePrompt }],
        { sessionId: member.agentId },
      );
      if (disposed || requestAttempt !== attempt) return;
      events.dispatchEvent({
        type: "character:speak",
        agentId: member.agentId,
        text,
      });
    } catch {
      // A rejected completion leaves the script unchanged.
    } finally {
      if (requestAttempt === attempt) clearAttempt();
    }
  }

  const stopCouncilStart = events.addEventListener("council:start", () => {
    if (disposed || active) return;
    const index = Math.min(
      roster.length - 1,
      Math.max(0, Math.floor(random() * roster.length)),
    );
    const member = roster[index];
    if (!member) return;

    active = true;
    attempt += 1;
    selected = member;
    waitingForSeating = false;
    expectedMoveId = undefined;

    if (member.isSeated()) {
      void requestJoke(attempt, member);
      return;
    }

    waitingForSeating = true;
    const pendingMoveId = latestSeatMoves.get(member.agentId);
    if (pendingMoveId && !completedMoves.has(pendingMoveId)) {
      expectedMoveId = pendingMoveId;
    }
  });

  const stopMove = events.addEventListener("character:move", (event) => {
    const member = seatMemberFor(event);
    if (!member) return;
    latestSeatMoves.set(member.agentId, event.moveId);
    if (waitingForSeating && selected?.agentId === member.agentId) {
      expectedMoveId = event.moveId;
    }
  });

  const settleMove = (event: MoveResult): void => {
    completedMoves.add(event.moveId);
    if (
      !waitingForSeating ||
      !selected ||
      selected.agentId !== event.agentId ||
      event.moveId !== expectedMoveId
    ) {
      return;
    }

    const requestAttempt = attempt;
    waitingForSeating = false;
    expectedMoveId = undefined;
    if (event.type === "character:move-failed") {
      clearAttempt();
      return;
    }
    void requestJoke(requestAttempt, selected);
  };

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
    attempt += 1;
    clearAttempt();
    stopCouncilStart();
    stopMove();
    stopSucceeded();
    stopFailed();
  };
}
