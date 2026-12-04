import { expect, test } from "@playwright/test";
import type { Events } from "@swarmex/events";
import type {
  ChatCompletion,
  ChatCompletionOptions,
  ChatMessage,
} from "../src/game/completion/chat-completion";
import { registerCouncilJoke } from "../src/game/council/council-joke";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { Game } from "../src/game/game";

type Call = Readonly<{
  messages: readonly ChatMessage[];
  options: ChatCompletionOptions;
}>;

class EchoCompletion implements ChatCompletion {
  readonly calls: Call[] = [];

  async createChatCompletion(
    messages: readonly ChatMessage[],
    options: ChatCompletionOptions,
  ): Promise<string> {
    this.calls.push({ messages: [...messages], options });
    return messages.at(-1)?.content ?? "";
  }
}

class DeferredCompletion implements ChatCompletion {
  readonly calls: Call[] = [];
  readonly #pending: {
    resolve: (text: string) => void;
    reject: (reason?: unknown) => void;
  }[] = [];

  createChatCompletion(
    messages: readonly ChatMessage[],
    options: ChatCompletionOptions,
  ): Promise<string> {
    this.calls.push({ messages: [...messages], options });
    return new Promise<string>((resolve, reject) => {
      this.#pending.push({ resolve, reject });
    });
  }

  resolve(text: string): void {
    this.#pending.shift()?.resolve(text);
  }

  reject(reason?: unknown): void {
    this.#pending.shift()?.reject(reason);
  }
}

async function settle(): Promise<void> {
  for (let microtask = 0; microtask < 6; microtask++) {
    await Promise.resolve();
  }
}

function startSession(completion: ChatCompletion) {
  const feed = new SyntheticEventFeed();
  const game = new Game({ completion, random: () => 0 });
  const disconnect = game.connect(feed);
  feed.start();
  const speech: Events[] = [];
  const stopSpeech = feed.addEventListener("character:speak", (event) =>
    speech.push(event),
  );
  return {
    feed,
    game,
    speech,
    dispose: () => {
      stopSpeech();
      feed.stop();
      disconnect();
    },
  };
}

test("waits for the selected Character's seating acknowledgment before echoing a joke", async () => {
  const completion = new EchoCompletion();
  const session = startSession(completion);

  try {
    session.feed.dispatchEvent({ type: "council:start" });
    // A stale acknowledgment must not stand in for the current seating move.
    session.feed.dispatchEvent({
      type: "character:move-succeeded",
      moveId: "stale-seat",
      agentId: "mira",
      x: 49,
      y: 79,
      sat: true,
    });
    session.game.advance(100);
    await settle();
    expect(completion.calls).toEqual([]);
    expect(session.speech).toEqual([]);

    session.game.advance(6_000);
    await settle();
    expect(completion.calls).toHaveLength(1);
    expect(completion.calls[0].options).toEqual({ sessionId: "mira" });
    const prompt = completion.calls[0].messages.at(-1)?.content;
    expect(prompt).toBeTruthy();
    expect(session.speech).toEqual([
      { type: "character:speak", agentId: "mira", text: prompt },
    ]);

    session.game.advance(6_000);
    await settle();
    expect(session.speech).toHaveLength(1);
  } finally {
    session.dispose();
  }
});

test("requires the matching acknowledgment to report seating at the assigned chair", async () => {
  const feed = new SyntheticEventFeed();
  const completion = new EchoCompletion();
  const chair = { x: 49, y: 79 };
  const stop = registerCouncilJoke({
    events: feed,
    roster: [{ agentId: "mira", chair, isSeated: () => false }],
    completion,
  });
  feed.start();

  try {
    feed.dispatchEvent({ type: "council:start" });
    const target = { agentId: "mira", moveId: "seat-mira", ...chair };
    feed.dispatchEvent({
      type: "character:move",
      ...target,
      sitOnArrival: true,
    });
    const arrival = { type: "character:move-succeeded", ...target } as const;
    feed.dispatchEvent({ ...arrival, sat: false });
    feed.dispatchEvent({ ...arrival, x: chair.x + 1, sat: true });
    await settle();
    expect(completion.calls).toEqual([]);

    feed.dispatchEvent({ ...arrival, sat: true });
    await settle();
    expect(completion.calls.map(({ options }) => options.sessionId)).toEqual([
      "mira",
    ]);
  } finally {
    stop();
    feed.stop();
  }
});

test("an already seated Character requests the joke without waiting for a new move", async () => {
  const completion = new EchoCompletion();
  const session = startSession(completion);

  try {
    session.feed.dispatchEvent({ type: "council:start" });
    session.game.advance(6_000);
    await settle();
    expect(completion.calls).toHaveLength(1);

    session.game.advance(16);
    session.game.advance(2_400);
    session.feed.dispatchEvent({ type: "council:start" });
    await settle();

    expect(completion.calls).toHaveLength(2);
    expect(session.speech).toHaveLength(2);
    expect(session.speech[1]).toMatchObject({ agentId: "mira" });
  } finally {
    session.dispose();
  }
});

test("a matching move error ends the attempt without a completion or speech", async () => {
  const feed = new SyntheticEventFeed();
  const game = new Game();
  const completion = new EchoCompletion();
  const disconnect = game.connect(feed);
  const stopJoke = registerCouncilJoke({
    events: feed,
    roster: [{ agentId: "mira", chair: { x: 0, y: 0 }, isSeated: () => false }],
    completion,
    random: () => 0,
  });
  const speech: Events[] = [];
  const stopSpeech = feed.addEventListener("character:speak", (event) =>
    speech.push(event),
  );
  feed.start();

  try {
    feed.dispatchEvent({ type: "council:start" });
    feed.dispatchEvent({
      type: "character:move",
      moveId: "unreachable-seat",
      agentId: "mira",
      x: 0,
      y: 0,
      sitOnArrival: true,
    });

    game.advance(6_000);
    game.advance(6_000);
    await settle();

    expect(completion.calls).toEqual([]);
    expect(speech).toEqual([]);
  } finally {
    stopSpeech();
    stopJoke();
    feed.stop();
    disconnect();
  }
});

test("ignores council starts while waiting and allows a new joke after completion", async () => {
  const completion = new DeferredCompletion();
  const session = startSession(completion);

  try {
    session.feed.dispatchEvent({ type: "council:start" });
    session.game.advance(6_000);
    await settle();
    expect(completion.calls).toHaveLength(1);

    session.feed.dispatchEvent({ type: "council:start" });
    session.game.advance(6_000);
    await settle();
    expect(completion.calls).toHaveLength(1);

    completion.resolve("Pending joke.");
    await settle();
    expect(session.speech).toEqual([
      { type: "character:speak", agentId: "mira", text: "Pending joke." },
    ]);

    session.feed.dispatchEvent({ type: "council:start" });
    await settle();
    expect(completion.calls).toHaveLength(2);
  } finally {
    session.dispose();
  }
});

test("a rejected completion produces no speech and releases the attempt", async () => {
  const completion = new DeferredCompletion();
  const session = startSession(completion);

  try {
    session.feed.dispatchEvent({ type: "council:start" });
    session.game.advance(6_000);
    await settle();
    expect(completion.calls).toHaveLength(1);

    completion.reject(new Error("provider unavailable"));
    await settle();
    expect(session.speech).toEqual([]);

    session.feed.dispatchEvent({ type: "council:start" });
    await settle();
    expect(completion.calls).toHaveLength(2);
  } finally {
    session.dispose();
  }
});

test("teardown prevents a late completion from speaking or starting another request", async () => {
  const feed = new SyntheticEventFeed();
  const completion = new DeferredCompletion();
  const game = new Game({ completion, random: () => 0 });
  const disconnect = game.connect(feed);
  feed.start();

  try {
    feed.dispatchEvent({ type: "council:start" });
    game.advance(6_000);
    await settle();
    expect(completion.calls).toHaveLength(1);

    feed.stop();
    disconnect();
    feed.start();
    const speech: Events[] = [];
    feed.addEventListener("character:speak", (event) => speech.push(event));

    completion.resolve("Late joke.");
    await settle();
    expect(speech).toEqual([]);

    feed.dispatchEvent({ type: "council:start" });
    await settle();
    expect(completion.calls).toHaveLength(1);
  } finally {
    feed.stop();
    disconnect();
  }
});
