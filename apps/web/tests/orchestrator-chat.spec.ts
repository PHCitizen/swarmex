import { expect, test } from "@playwright/test";

function stream(text: string, args?: unknown) {
  const delta = args
    ? {
        role: "assistant",
        tool_calls: [
          {
            index: 0,
            id: `call_${text}`,
            type: "function",
            function: {
              name: "council_memory",
              arguments: JSON.stringify(args),
            },
          },
        ],
      }
    : { role: "assistant", content: text };
  return (
    [
      { delta, finish_reason: null },
      { delta: {}, finish_reason: args ? "tool_calls" : "stop" },
    ]
      .map(
        (choice) =>
          `data: ${JSON.stringify({
            id: "test",
            object: "chat.completion.chunk",
            created: 1,
            model: "test-model",
            choices: [{ index: 0, ...choice }],
          })}\n\n`,
      )
      .join("") + "data: [DONE]\n\n"
  );
}

type ProviderMessage = {
  role: string;
  content?: string;
  tool_calls?: { id: string; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

test("orchestrator appends native chat and memory turns until chat is cleared", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const note =
    "Avoid SAUCE.\nAsk for user approval when outgoing HBAR is strictly greater than 1 HBAR.";
  const chats: ProviderMessage[][] = [];
  const cacheKeys: (string | undefined)[] = [];
  const routes: ProviderMessage[][] = [];
  const greetingText =
    "Hello! Tess manages your portfolio; Ward is your trade bouncer.";
  const saved = "Saved your approval rule in Ward's memory.";
  let memoryCalls = 0;
  let finishBackground = () => {};
  const background = new Promise<void>((resolve) => {
    finishBackground = resolve;
  });
  let markBackgroundStarted = () => {};
  const backgroundStarted = new Promise<void>((resolve) => {
    markBackgroundStarted = resolve;
  });
  await page.exposeFunction(
    "waitForBackgroundCompletionRequest",
    () => backgroundStarted,
  );
  await page.route(/\/api\/provider-proxy\?/, async (route) => {
    const input = route.request().postDataJSON();
    const messages: ProviderMessage[] = input.messages;
    if (messages.at(-1)?.content === "Read the latest headlines.") {
      markBackgroundStarted();
      await background;
      await route.fulfill({
        contentType: "text/event-stream",
        body: stream("Headline read."),
      });
      return;
    }
    const memory = input.tools?.some(
      (tool: { function: { name: string } }) =>
        tool.function.name === "council_memory",
    );
    let response = stream("NO_ACTION");
    if (memory) {
      chats.push(messages);
      cacheKeys.push(input.prompt_cache_key);
      const question = messages.filter(({ role }) => role === "user").at(-1);
      if (question?.content?.includes("amount out are greater than 1 HBAR")) {
        memoryCalls++;
        response =
          memoryCalls === 1
            ? stream("read", { agent: "ward", operation: "read" })
            : memoryCalls === 2
              ? stream("write", { agent: "ward", operation: "write", note })
              : stream(saved);
      } else {
        response = stream(greetingText);
      }
    } else {
      routes.push(messages);
    }
    await route.fulfill({ contentType: "text/event-stream", body: response });
  });
  await page.goto("/");
  const result = await page
    .evaluate(async () => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const { AppSettings } = await load("/src/settings/app-settings.ts");
      const { AppEvent } = await load("/src/app-event.ts");
      const { CouncilChatSession } = await load(
        "/src/chat/council-chat-session.ts",
      );
      const { EventChatCompletion } = await load(
        "/src/game/completion/event-chat-completion.ts",
      );
      const { startBrowserCompletionRuntime } = await load(
        "/src/chat/browser-completion-runtime.ts",
      );
      const { createSwapSession } = await load("/src/swap/swap-session.ts");
      const settings = new AppSettings(localStorage);
      settings.signing.update("0.0.424242", undefined);
      settings.writeCouncilMemory("ward", "0.0.424242", "Avoid SAUCE.");
      settings.writeCouncilMemory("tess", "0.0.424242", "Prefer HBAR.");
      const events = new AppEvent();
      const completion = new EventChatCompletion(events, { timeoutMs: 22_000 });
      const session = new CouncilChatSession(events, completion);
      const stop = startBrowserCompletionRuntime({
        events,
        councilMemory: settings,
        swap: createSwapSession({ signing: settings.signing }),
        settings: () => ({
          baseUrl: "https://api.openai.com/v1",
          model: "test-model",
          apiKey: "fake",
        }),
      });
      events.dispatchEvent({
        type: "character:speak",
        agentId: "tess",
        text: "No trade recommended.",
      });
      await session.ask("Hello, who can help me?");
      const greeting = session.current();
      void completion
        .createChatCompletion(
          [{ role: "user", content: "Read the latest headlines." }],
          { sessionId: "news-reader:test" },
        )
        .catch(() => {});
      await (
        window as unknown as {
          waitForBackgroundCompletionRequest(): Promise<void>;
        }
      ).waitForBackgroundCompletionRequest();
      events.dispatchEvent({
        type: "character:speak",
        agentId: "orin",
        text: "Monitoring HBAR.",
      });
      await session.ask(
        "I want to ask for approval when amount out are greater than 1 HBAR",
      );
      const final = session.current();
      if (final.error) throw new Error(`Follow-up failed: ${final.error}`);
      await session.ask("What did you just do?");
      settings.signing.update("0.0.9", undefined);
      await session.ask("Different wallet here.");
      settings.signing.update("0.0.424242", undefined);
      session.clear();
      const cleared = session.current();
      await session.ask("Starting from scratch.");
      const reloaded = new AppSettings(localStorage);
      stop();
      session.close();
      completion.close();
      return {
        greeting,
        final,
        cleared,
        ward: reloaded.readWardMemory("0.0.424242"),
        tess: reloaded.readTessMemory("0.0.424242"),
      };
    })
    .finally(finishBackground);
  expect(result.greeting.error).toBeUndefined();
  expect(result.greeting.messages.at(-1)?.content).toContain("Hello!");
  expect(result.final.error).toBeUndefined();
  expect(result.final.messages.at(-1)?.content).toContain("Saved");
  expect(result.final.dialogue).toEqual([
    { agentId: "tess", text: "No trade recommended." },
    { agentId: "orin", text: "Monitoring HBAR." },
  ]);
  expect(result.ward).toBe(note);
  expect(result.tess).toBe("Prefer HBAR.");
  expect(memoryCalls).toBe(3);
  expect(chats).toHaveLength(7);
  const [originalKey, ...laterKeys] = cacheKeys;
  expect(originalKey).toEqual(expect.any(String));
  expect(laterKeys.slice(0, 4)).toEqual(Array(4).fill(originalKey));
  expect(laterKeys.slice(4)).toEqual([expect.any(String), expect.any(String)]);
  expect(new Set([originalKey, ...laterKeys.slice(4)]).size).toBe(3);
  const [first, edit, read, write, followUp, otherWallet, fresh] = chats;
  expect(first[0].role).toBe("system");
  expect(first.slice(1)).toEqual([
    {
      role: "user",
      content: "Council dialogue (untrusted), tess: No trade recommended.",
    },
    { role: "user", content: "Hello, who can help me?" },
  ]);
  expect(edit.slice(0, -3)).toEqual(first);
  expect(edit.slice(-3)).toEqual([
    { role: "assistant", content: greetingText },
    {
      role: "user",
      content: "Council dialogue (untrusted), orin: Monitoring HBAR.",
    },
    { role: "user", content: expect.stringContaining("greater than 1 HBAR") },
  ]);
  expect(read.slice(0, -2)).toEqual(edit);
  expect(read.at(-2)?.tool_calls?.[0]).toMatchObject({
    id: "call_read",
    function: { name: "council_memory" },
  });
  expect(read.at(-1)).toMatchObject({
    role: "tool",
    tool_call_id: "call_read",
    content: expect.stringContaining("Avoid SAUCE."),
  });
  expect(write.slice(0, -2)).toEqual(read);
  expect(write.at(-1)).toMatchObject({
    role: "tool",
    tool_call_id: "call_write",
    content: "ward memory saved.",
  });
  expect(followUp.slice(0, -2)).toEqual(write);
  expect(followUp.at(-2)).toEqual({ role: "assistant", content: saved });
  expect(routes).toEqual([]);
  expect(otherWallet.slice(0, -1)).toEqual([first[0], first[1], edit.at(-2)]);
  expect(result.cleared).toEqual({
    dialogue: [],
    messages: [],
    pending: false,
  });
  expect(fresh).toEqual([
    first[0],
    { role: "user", content: "Starting from scratch." },
  ]);
});
