import { expect, type Page, test } from "@playwright/test";

const joke = "Why did the vault nap? It needed a safe space.";
const providerTarget = "https://fake.example:8443/openai/v1/chat/completions";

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
  await page
    .getByLabel("API base URL")
    .fill("https://fake.example:8443/openai/v1/");
  await page.getByLabel("Model").fill("test-model");
  await page.getByLabel("API key").fill("test-key");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Close settings" }).click();
}

for (const failure of [
  { status: 401, expected: "The AI provider rejected the API key (HTTP 401)." },
  { status: 403, expected: "The AI request was forbidden (HTTP 403)." },
  {
    status: 404,
    expected: "The AI endpoint or model was not found (HTTP 404).",
  },
  {
    status: 429,
    expected: "The AI provider is rate-limited or out of quota (HTTP 429).",
  },
  {
    status: 502,
    expected: "The AI provider or proxy is unavailable (HTTP 502).",
  },
]) {
  test(`the Council guide reports an actionable provider HTTP ${failure.status} error without exposing provider details`, async ({
    page,
  }) => {
    await page.route(/\/api\/provider-proxy\?/, (route) =>
      route.fulfill({
        status: failure.status,
        contentType: "application/json",
        body: JSON.stringify({
          error: { message: "Provider rejected secret test-key" },
        }),
      }),
    );
    await configureProvider(page);
    await page
      .getByRole("button", { name: "Ask the Council", exact: true })
      .click();
    await page
      .getByLabel("Ask about the dialogue or request a swap")
      .fill("what going on?");
    await page.getByRole("button", { name: "Send question" }).click();
    await expect(page.getByRole("alert")).toContainText(failure.expected, {
      timeout: 20_000,
    });
    await expect(page.getByRole("alert")).not.toContainText("test-key");
  });
}

test("the Council guide can recover after a provider failure without reusing an old error", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\/api\/provider-proxy\?/, (route) => {
    requests++;
    return requests < 3
      ? route.fulfill({
          status: requests === 1 ? 401 : 404,
          contentType: "application/json",
          body: JSON.stringify({
            error: { message: "Provider rejected the request" },
          }),
        })
      : route.fulfill({
          status: 200,
          contentType: "text/event-stream",
          body: `${chunk("The provider connection is working again.")}${chunk("", "stop")}data: [DONE]\n\n`,
        });
  });
  await configureProvider(page);
  await page
    .getByRole("button", { name: "Ask the Council", exact: true })
    .click();
  for (const status of [401, 404]) {
    await page
      .getByLabel("Ask about the dialogue or request a swap")
      .fill("what going on?");
    await page.getByRole("button", { name: "Send question" }).click();
    await expect(page.getByRole("alert")).toContainText(`HTTP ${status}`, {
      timeout: 20_000,
    });
  }
  await page
    .getByLabel("Ask about the dialogue or request a swap")
    .fill("Try again");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByRole("log", { name: "Chat messages" })).toContainText(
    "The provider connection is working again.",
    { timeout: 20_000 },
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
});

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
