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

test("orchestrator chats normally, retains Council logs, and edits Ward memory through real runtime tools", async ({
  page,
}) => {
  const note =
    "Avoid SAUCE.\nAsk for user approval when outgoing HBAR is strictly greater than 1 HBAR.";
  const inputs: string[] = [];
  let memoryCalls = 0;
  await page.route(/\/api\/provider-proxy\?/, async (route) => {
    const input = route.request().postDataJSON();
    inputs.push(JSON.stringify(input));
    const memory = input.tools?.some(
      (tool: { function: { name: string } }) =>
        tool.function.name === "council_memory",
    );
    let response = stream("NO_ACTION");
    if (memory) {
      const transcript = JSON.stringify(input.messages);
      if (transcript.includes("amount out are greater than 1 HBAR")) {
        memoryCalls++;
        response =
          memoryCalls === 1
            ? stream("read", { agent: "ward", operation: "read" })
            : memoryCalls === 2
              ? stream("write", { agent: "ward", operation: "write", note })
              : stream("Saved your approval rule in Ward's memory.");
      } else {
        response = stream(
          "Hello! Tess manages your portfolio; Ward is your trade bouncer.",
        );
      }
    }
    await route.fulfill({ contentType: "text/event-stream", body: response });
  });
  await page.goto("/");
  const result = await page.evaluate(async () => {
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
    const session = new CouncilChatSession(
      events,
      new EventChatCompletion(events),
    );
    const stop = startBrowserCompletionRuntime({
      events,
      councilMemory: settings,
      swap: createSwapSession({ signing: settings.signing }),
      settings: () => ({
        baseUrl: "https://fake.example/v1",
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
    await session.ask(
      "I want to ask for approval when amount out are greater than 1 HBAR",
    );
    const final = session.current();
    const reloaded = new AppSettings(localStorage);
    stop();
    session.close();
    return {
      greeting,
      final,
      ward: reloaded.readWardMemory("0.0.424242"),
      tess: reloaded.readTessMemory("0.0.424242"),
    };
  });
  expect(result.greeting.error).toBeUndefined();
  expect(result.greeting.messages.at(-1)?.content).toContain("Hello!");
  expect(result.final.error).toBeUndefined();
  expect(result.final.messages.at(-1)?.content).toContain("Saved");
  expect(result.final.dialogue).toEqual([
    { agentId: "tess", text: "No trade recommended." },
  ]);
  expect(result.ward).toBe(note);
  expect(result.tess).toBe("Prefer HBAR.");
  expect(memoryCalls).toBe(3);
  expect(inputs.at(-1)).toContain("Hello, who can help me?");
});
