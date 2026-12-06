import { expect, test } from "@playwright/test";
import { EventChatCompletion } from "../src/game/completion/event-chat-completion";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { Game } from "../src/game/game";

function startGame() {
  const feed = new SyntheticEventFeed();
  const game = new Game();
  game.connect(feed);
  feed.start();
  const speak = (agentId: string, text: string) =>
    feed.dispatchEvent({ type: "character:speak", agentId, text });
  const speech = () => game.inhabitants.map(({ state }) => state.speech);
  return { feed, game, speak, speech };
}

test("only the Character backed by the addressed Agent shows the line", () => {
  const { game, speak, speech } = startGame();
  expect(speak("orin", "Ready.")).toBe(true);
  game.advance(16);
  expect(speech()).toEqual([null, "Ready.", null, null, null]);
});

test("queued speech waits for the walk and the previous bubble to clear", () => {
  const { feed, game, speak, speech } = startGame();
  feed.dispatchEvent({
    type: "character:move",
    moveId: "walk-to-chair",
    agentId: "mira",
    x: 49,
    y: 79,
    sitOnArrival: true,
  });
  speak("mira", "First.");
  speak("mira", "Second.");

  game.advance(500);
  expect(game.newsReader.state.activity).toBe("walking");
  expect(speech()[0]).toBeNull();
  game.advance(6_000);
  expect(game.newsReader.state.activity).toBe("seated");

  game.advance(16);
  expect(speech()[0]).toBe("First.");
  game.advance(500);
  expect(speech()[0]).toBe("First.");
  game.advance(3_000);
  expect(speech()[0]).toBeNull();
  game.advance(16);
  expect(speech()[0]).toBe("Second.");
});

test("different Characters can show speech at the same time", () => {
  const { game, speak, speech } = startGame();
  speak("mira", "Hello.");
  game.advance(16);
  speak("sable", "Hi.");
  game.advance(16);
  expect(speech()).toEqual(["Hello.", null, "Hi.", null, null]);
});

for (const outcome of ["succeeded", "failed"] as const) {
  test(`thinking stays visible until completion ${outcome}`, async () => {
    const { feed, game, speech } = startGame();
    const completion = new EventChatCompletion(feed, {
      createRequestId: () => "thinking-request",
    });
    const result = completion
      .createChatCompletion([], {
        sessionId: "council-orin",
        agentId: "orin",
      })
      .catch(() => null);

    expect(speech()).toEqual([null, "thinking...", null, null, null]);
    game.advance(10_000);
    expect(speech()[1]).toBe("thinking...");
    feed.dispatchEvent(
      outcome === "succeeded"
        ? {
            type: "chat:completion-succeeded",
            requestId: "thinking-request",
            sessionId: "council-orin",
            text: "Ready.",
          }
        : {
            type: "chat:completion-failed",
            requestId: "thinking-request",
            sessionId: "council-orin",
            message: "Unavailable.",
          },
    );
    await result;
    expect(speech()[1]).toBeNull();
    completion.close();
  });
}

test("closing a pending completion clears thinking", async () => {
  const { feed, speech } = startGame();
  const completion = new EventChatCompletion(feed);
  const result = completion
    .createChatCompletion([], {
      sessionId: "council-sable",
      agentId: "sable",
    })
    .catch(() => null);
  expect(speech()[2]).toBe("thinking...");
  completion.close();
  await result;
  expect(speech()[2]).toBeNull();
});

test("a completion timeout clears thinking", async () => {
  const { feed, speech } = startGame();
  const completion = new EventChatCompletion(feed, { timeoutMs: 10 });
  const result = completion
    .createChatCompletion([], { sessionId: "council-tess", agentId: "tess" })
    .catch(() => null);
  expect(speech()[3]).toBe("thinking...");
  await result;
  expect(speech()[3]).toBeNull();
  completion.close();
});

test("thinking tracks overlapping requests and ignores unrelated results", async () => {
  const { feed, speech } = startGame();
  let id = 0;
  const completion = new EventChatCompletion(feed, {
    createRequestId: () => `request-${++id}`,
  });
  const first = completion.createChatCompletion([], {
    sessionId: "first",
    agentId: "orin",
  });
  const second = completion.createChatCompletion([], {
    sessionId: "second",
    agentId: "orin",
  });
  feed.dispatchEvent({
    type: "chat:completion-succeeded",
    requestId: "request-1",
    sessionId: "wrong-session",
    text: "Unrelated.",
  });
  expect(speech()[1]).toBe("thinking...");
  feed.dispatchEvent({
    type: "chat:completion-succeeded",
    requestId: "request-2",
    sessionId: "second",
    text: "Second.",
  });
  await second;
  expect(speech()[1]).toBe("thinking...");
  feed.dispatchEvent({
    type: "chat:completion-succeeded",
    requestId: "request-1",
    sessionId: "first",
    text: "First.",
  });
  await first;
  expect(speech()[1]).toBeNull();
  completion.close();
});

test("explicit dialogue replaces thinking without waiting for the request", async () => {
  const { feed, speak, speech } = startGame();
  const completion = new EventChatCompletion(feed);
  const result = completion
    .createChatCompletion([], { sessionId: "council-ward", agentId: "ward" })
    .catch(() => null);
  expect(speech()[4]).toBe("thinking...");
  speak("ward", "The Council timed out.");
  expect(speech()[4]).toBe("The Council timed out.");
  completion.close();
  await result;
  expect(speech()[4]).toBe("The Council timed out.");
});
