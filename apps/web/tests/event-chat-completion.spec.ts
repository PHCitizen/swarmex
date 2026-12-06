import { expect, test } from "@playwright/test";
import type { Events } from "@swarmex/events";
import { EventChatCompletion } from "../src/game/completion/event-chat-completion";
import { SyntheticEventFeed } from "../src/game/events/event-feed";

type Request = Extract<Events, { type: "chat:completion-request" }>;

function start(timeoutMs = 1_000) {
  const feed = new SyntheticEventFeed();
  feed.start();
  const completion = new EventChatCompletion(feed, { timeoutMs });
  const requests: Request[] = [];
  const stop = feed.addEventListener("chat:completion-request", (event) =>
    requests.push(event),
  );
  return {
    feed,
    completion,
    requests,
    dispose: () => {
      stop();
      completion.close();
      feed.stop();
    },
  };
}

test("settles overlapping requests from their own out-of-order terminal events", async () => {
  const session = start();

  try {
    const first = session.completion.createChatCompletion(
      [{ role: "user", content: "first" }],
      { sessionId: "mira" },
    );
    const second = session.completion.createChatCompletion(
      [{ role: "user", content: "second" }],
      { sessionId: "orin" },
    );
    expect(session.requests).toHaveLength(2);

    const [firstRequest, secondRequest] = session.requests;
    session.feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId: secondRequest.requestId,
      sessionId: secondRequest.sessionId,
      text: "second answer",
    });
    await expect(second).resolves.toBe("second answer");

    session.feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId: firstRequest.requestId,
      sessionId: firstRequest.sessionId,
      text: "first answer",
    });
    await expect(first).resolves.toBe("first answer");

    // A late duplicate cannot settle anything again or affect another call.
    session.feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId: firstRequest.requestId,
      sessionId: firstRequest.sessionId,
      text: "late answer",
    });
  } finally {
    session.dispose();
  }
});

test("matches both request and session IDs before settling", async () => {
  const session = start();

  try {
    const pending = session.completion.createChatCompletion(
      [{ role: "user", content: "joke" }],
      { sessionId: "mira" },
    );
    const [{ requestId }] = session.requests;

    session.feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId,
      sessionId: "orin",
      text: "wrong session",
    });
    session.feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId: `${requestId}-other`,
      sessionId: "mira",
      text: "wrong request",
    });

    session.feed.dispatchEvent({
      type: "chat:completion-failed",
      requestId,
      sessionId: "mira",
      message: "provider unavailable",
    });
    await expect(pending).rejects.toThrow("provider unavailable");
  } finally {
    session.dispose();
  }
});

test("rejects on timeout and ignores a late response", async () => {
  const session = start(10);

  try {
    const timedOut = session.completion.createChatCompletion(
      [{ role: "user", content: "slow" }],
      { sessionId: "mira" },
    );
    await expect(timedOut).rejects.toThrow("timed out");
    const [{ requestId }] = session.requests;

    session.feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId,
      sessionId: "mira",
      text: "too late",
    });

    const next = session.completion.createChatCompletion(
      [{ role: "user", content: "next" }],
      { sessionId: "mira" },
    );
    const nextRequest = session.requests[1];
    session.feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId: nextRequest.requestId,
      sessionId: "mira",
      text: "fresh",
    });
    await expect(next).resolves.toBe("fresh");
  } finally {
    session.dispose();
  }
});

test("teardown rejects pending calls and refuses new ones", async () => {
  const session = start();

  const pending = session.completion.createChatCompletion(
    [{ role: "user", content: "joke" }],
    { sessionId: "mira" },
  );
  const [{ requestId }] = session.requests;
  session.completion.close();

  await expect(pending).rejects.toThrow("closed");
  session.feed.dispatchEvent({
    type: "chat:completion-succeeded",
    requestId,
    sessionId: "mira",
    text: "late joke",
  });
  await expect(
    session.completion.createChatCompletion(
      [{ role: "user", content: "again" }],
      { sessionId: "mira" },
    ),
  ).rejects.toThrow("closed");

  session.dispose();
});

test("bridges Ward swap quote requests for an active completion and rejects late or mismatched ones", async () => {
  const session = start();
  const quoteResponses: Events[] = [];
  const stopSuccess = session.feed.addEventListener(
    "chat:ward-quote-succeeded",
    (event) => quoteResponses.push(event),
  );
  const stopFailure = session.feed.addEventListener(
    "chat:ward-quote-failed",
    (event) => quoteResponses.push(event),
  );

  try {
    const wardCalls: unknown[] = [];
    const pending = session.completion.createChatCompletion(
      [{ role: "user", content: "Review trade." }],
      {
        sessionId: "council-ward:1",
        wardSwap: async (args) => {
          wardCalls.push(args);
          if (args.amount === "99") {
            throw new Error(
              "Ward's swap quote must match Tess's exact pair and input amount.",
            );
          }
          return JSON.stringify({ quote: { amountOut: "95" } });
        },
      },
    );

    expect(session.requests).toHaveLength(1);
    const [{ requestId, sessionId, wardReview }] = session.requests;
    expect(wardReview).toBe(true);

    session.feed.dispatchEvent({
      type: "chat:ward-quote-request",
      requestId,
      quoteRequestId: "q-bad",
      sessionId,
      from: "HBAR",
      to: "USDC",
      amount: "99",
    });
    await expect.poll(() => quoteResponses.length).toBe(1);
    expect(quoteResponses[0]).toEqual({
      type: "chat:ward-quote-failed",
      requestId,
      quoteRequestId: "q-bad",
      sessionId,
      message:
        "Ward's swap quote must match Tess's exact pair and input amount.",
    });

    session.feed.dispatchEvent({
      type: "chat:ward-quote-request",
      requestId,
      quoteRequestId: "q-ok",
      sessionId,
      from: "HBAR",
      to: "USDC",
      amount: "4",
    });
    await expect.poll(() => quoteResponses.length).toBe(2);
    expect(quoteResponses[1]).toEqual({
      type: "chat:ward-quote-succeeded",
      requestId,
      quoteRequestId: "q-ok",
      sessionId,
      output: JSON.stringify({ quote: { amountOut: "95" } }),
    });

    session.feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId,
      sessionId,
      text: '{"verdict":"PASS","informationSufficient":true,"rationale":"Ok."}',
    });
    await expect(pending).resolves.toContain('"PASS"');

    // A late quote request after completion settled must not invoke wardSwap.
    session.feed.dispatchEvent({
      type: "chat:ward-quote-request",
      requestId,
      quoteRequestId: "q-late",
      sessionId,
      from: "HBAR",
      to: "USDC",
      amount: "4",
    });
    await expect.poll(() => quoteResponses.length).toBe(3);
    expect(quoteResponses[2]).toEqual({
      type: "chat:ward-quote-failed",
      requestId,
      quoteRequestId: "q-late",
      sessionId,
      message: "Ward review is no longer active.",
    });
    expect(wardCalls).toHaveLength(2);
  } finally {
    stopSuccess();
    stopFailure();
    session.dispose();
  }
});
