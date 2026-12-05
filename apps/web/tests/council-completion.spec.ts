import { expect, type Page, test } from "@playwright/test";

const joke = "Why did the vault nap? It needed a safe space.";
const providerTarget = "https://fake.example/v1/chat/completions";

function chunk(content: string, finishReason: string | null = null) {
  return `data: ${JSON.stringify({
    id: "chatcmpl-test",
    object: "chat.completion.chunk",
    created: 1,
    model: "test-model",
    choices: [
      {
        index: 0,
        delta: content ? { role: "assistant", content } : {},
        finish_reason: finishReason,
      },
    ],
  })}\n\n`;
}

async function configureProvider(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open settings" }).click();
  await page.getByLabel("Protocol").selectOption("https");
  await page.getByLabel("Host").fill("fake.example");
  await page.getByLabel("Port").fill("");
  await page.getByLabel("API base path").fill("/v1");
  await page.getByLabel("Model").fill("test-model");
  await page.getByLabel("API key").fill("test-key");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Close settings" }).click();
}

test("the selected Character speaks the intercepted provider answer", async ({
  page,
}) => {
  test.setTimeout(40_000);

  let outgoing:
    | Readonly<{
        target: string | null;
        model: unknown;
        messages: unknown;
        tools: unknown;
      }>
    | undefined;

  await page.route(/\/api\/provider-proxy\?/, async (route) => {
    const request = route.request();
    const body = request.postDataJSON() as {
      model?: unknown;
      messages?: unknown;
      tools?: unknown;
    };
    outgoing = {
      target: new URL(request.url()).searchParams.get("url"),
      model: body.model,
      messages: body.messages,
      tools: body.tools,
    };
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
      body: `${chunk(joke)}${chunk("", "stop")}data: [DONE]\n\n`,
    });
  });

  await configureProvider(page);

  await page.getByRole("button", { name: "Debugger" }).click();

  await expect(
    page.getByRole("button", { name: "Trigger Council Start" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Trigger Council Start" }).click();

  await expect
    .poll(() => outgoing?.target, { timeout: 20_000 })
    .toBe(providerTarget);
  expect(outgoing?.model).toBe("test-model");
  expect(outgoing?.tools ?? []).toEqual([]);
  expect(outgoing?.messages).toContainEqual({
    role: "user",
    content: "Tell the Council Room a short joke.",
  });

  const log = page.getByRole("region", { name: "Event Log" });
  await expect(log).toContainText(joke, { timeout: 20_000 });
  await expect(log).toContainText("character:speak");
  await expect(log).toContainText(/"agentId":"(?:mira|orin|sable)"/);
});

test("the Council guide offers the swap tool and sends its real validation failure back to the provider", async ({
  page,
}) => {
  const requests: {
    tools?: { function: { name: string } }[];
    messages: { role: string; content: string }[];
  }[] = [];
  await page.route(/\/api\/provider-proxy\?/, async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const toolCall = `data: ${JSON.stringify({
      id: "chatcmpl-swap",
      object: "chat.completion.chunk",
      created: 1,
      model: "test-model",
      choices: [
        {
          index: 0,
          delta: {
            role: "assistant",
            tool_calls: [
              {
                index: 0,
                id: "call_swap",
                type: "function",
                function: {
                  name: "swap",
                  arguments: JSON.stringify({
                    from: "HBAR",
                    to: "DOGE",
                    amount: "0.01",
                  }),
                },
              },
            ],
          },
          finish_reason: null,
        },
      ],
    })}\n\n`;
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
      body:
        requests.length === 1
          ? `${toolCall}${chunk("", "tool_calls")}data: [DONE]\n\n`
          : `${chunk("DOGE is not a supported testnet asset. No swap was executed.")}${chunk("", "stop")}data: [DONE]\n\n`,
    });
  });
  await configureProvider(page);
  await page
    .getByRole("button", { name: "Ask the Council", exact: true })
    .click();
  await page
    .getByLabel("Ask about the dialogue or request a swap")
    .fill("Swap 0.01 HBAR to DOGE");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect.poll(() => requests.length, { timeout: 20_000 }).toBe(2);
  expect(requests[0].tools?.map((tool) => tool.function.name)).toEqual([
    "swap",
  ]);
  const result = requests[1].messages.find(
    (message) => message.role === "tool",
  );
  expect(result?.content).toContain("Choose a supported testnet asset.");
  await expect(page.getByRole("log", { name: "Chat messages" })).toContainText(
    "No swap was executed.",
  );
});
