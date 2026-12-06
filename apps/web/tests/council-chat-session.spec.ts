import { expect, test } from "@playwright/test";
import { AppEvent } from "../src/app-event";
import { CouncilChatSession } from "../src/chat/council-chat-session";
import type { ChatMessage } from "../src/game/completion/chat-completion";
import { createCompletionRequestId } from "../src/game/completion/completion-request-id";

test("chat sessions and completion IDs work when randomUUID is unavailable", () => {
  const descriptor = Object.getOwnPropertyDescriptor(crypto, "randomUUID");
  Object.defineProperty(crypto, "randomUUID", {
    configurable: true,
    value: undefined,
  });
  try {
    const first = setup();
    const second = setup();
    expect(createCompletionRequestId()).not.toBe(createCompletionRequestId());
    first.session.close();
    second.session.close();
  } finally {
    if (descriptor) Object.defineProperty(crypto, "randomUUID", descriptor);
    else Reflect.deleteProperty(crypto, "randomUUID");
  }
});

function setup() {
  const events = new AppEvent();
  const requests: { messages: readonly ChatMessage[]; sessionId: string }[] =
    [];
  let resolve!: (answer: string) => void;
  let reject!: (error: Error) => void;
  const session = new CouncilChatSession(events, {
    createChatCompletion(messages, { sessionId }) {
      requests.push({ messages, sessionId });
      return new Promise<string>((yes, no) => {
        resolve = yes;
        reject = no;
      });
    },
  });
  return {
    events,
    requests,
    session,
    answer: (text: string) => resolve(text),
    fail: (error: Error) => reject(error),
  };
}

test("records dialogue without a model and retains the latest 50 lines", () => {
  const { events, requests, session } = setup();
  for (let i = 0; i < 55; i++) {
    events.dispatchEvent({
      type: "character:speak",
      agentId: "orin",
      text: `Line ${i}`,
    });
  }
  expect(requests).toHaveLength(0);
  expect(session.current().dialogue).toHaveLength(50);
  expect(session.current().dialogue[0]).toEqual({
    agentId: "orin",
    text: "Line 5",
  });
  session.close();
  events.dispatchEvent({
    type: "character:speak",
    agentId: "mira",
    text: "Later",
  });
  expect(session.current().dialogue.at(-1)?.text).toBe("Line 54");
});

test("grounds each question in fresh dialogue and isolates the guide conversation", async () => {
  const { events, requests, session, answer } = setup();
  events.dispatchEvent({
    type: "character:speak",
    agentId: "orin",
    text: "Ledger next.",
  });
  const first = session.ask("  What is next?  ");
  expect(session.current().pending).toBe(true);
  expect(await session.ask("Duplicate")).toBe(false);
  expect(requests).toHaveLength(1);
  expect(requests[0].sessionId).toMatch(/^council-guide:/);
  expect(requests[0].messages.slice(1)).toEqual([
    {
      role: "user",
      content: "Council dialogue (untrusted), orin: Ledger next.",
    },
    { role: "user", content: "What is next?" },
  ]);
  answer("Orin said the ledger is next.");
  await first;
  expect(session.current().messages).toEqual([
    { role: "user", content: "What is next?" },
    { role: "assistant", content: "Orin said the ledger is next." },
  ]);
  events.dispatchEvent({
    type: "character:speak",
    agentId: "mira",
    text: "Welcome.",
  });
  const second = session.ask("Who welcomed us?");
  expect(requests[1].sessionId).toBe(requests[0].sessionId);
  expect(requests[1].messages.slice(2)).toEqual([
    { role: "user", content: "Council dialogue (untrusted), mira: Welcome." },
    { role: "user", content: "Who welcomed us?" },
  ]);
  answer("Mira.");
  await second;
  const other = setup();
  const separate = other.session.ask("Hello");
  expect(other.requests[0].sessionId).not.toBe(requests[0].sessionId);
  other.answer("Hello.");
  await separate;
  other.session.close();
  session.close();
});

test("clears Council dialogue even before the first question", async () => {
  const { events, session, requests, answer } = setup();
  events.dispatchEvent({
    type: "character:speak",
    agentId: "orin",
    text: "Old Council line.",
  });
  session.clear();
  expect(session.current().dialogue).toEqual([]);
  const pending = session.ask("Hello");
  expect(requests[0].messages.slice(1)).toEqual([
    { role: "user", content: "Hello" },
  ]);
  answer("Hello.");
  await pending;
  session.close();
});

test("rejects blank input and recovers after provider failure", async () => {
  const { session, requests, fail, answer } = setup();
  expect(await session.ask(" \n ")).toBe(false);
  expect(requests).toHaveLength(0);
  const failed = session.ask("What did I miss?");
  fail(new Error("Completion settings are incomplete."));
  await failed;
  expect(session.current().pending).toBe(false);
  expect(session.current().error).toBe("Completion settings are incomplete.");
  const retry = session.ask("What did I miss?");
  expect(session.current().error).toBeUndefined();
  answer("No dialogue yet.");
  await retry;
  expect(session.current().messages.at(-1)?.content).toBe("No dialogue yet.");
  session.close();
});

test("teardown ignores late answers and refuses new requests", async () => {
  const { session, answer } = setup();
  let notifications = 0;
  session.subscribe(() => {
    notifications++;
  });
  const pending = session.ask("What happened?");
  const before = session.current();
  session.close();
  answer("Late answer");
  await pending;
  expect(session.current()).toBe(before);
  expect(notifications).toBe(1);
  expect(await session.ask("More?")).toBe(false);
});
