import { expect, test } from "@playwright/test";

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

test("the selected Character speaks the intercepted provider answer", async ({
  page,
}) => {
  test.setTimeout(40_000);

  let outgoing:
    | Readonly<{
        target: string | null;
        model: unknown;
        messages: unknown;
      }>
    | undefined;

  await page.route(/\/api\/provider-proxy\?/, async (route) => {
    const request = route.request();
    const body = request.postDataJSON() as {
      model?: unknown;
      messages?: unknown;
    };
    outgoing = {
      target: new URL(request.url()).searchParams.get("url"),
      model: body.model,
      messages: body.messages,
    };
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
      body: `${chunk(joke)}${chunk("", "stop")}data: [DONE]\n\n`,
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Completion Settings" }).click();
  await page.getByLabel("Protocol").selectOption("https");
  await page.getByLabel("Host").fill("fake.example");
  await page.getByLabel("Port").fill("");
  await page.getByLabel("API base path").fill("/v1");
  await page.getByLabel("Model").fill("test-model");
  await page.getByLabel("API key").fill("test-key");
  await page.getByRole("button", { name: "Save completion settings" }).click();
  await expect(
    page.getByText("Settings saved for new requests."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close settings" }).click();

  await page.getByRole("button", { name: "Debugger" }).click();

  await expect(
    page.getByRole("button", { name: "Trigger Council Start" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Trigger Council Start" }).click();

  await expect
    .poll(() => outgoing?.target, { timeout: 20_000 })
    .toBe(providerTarget);
  expect(outgoing?.model).toBe("test-model");
  expect(outgoing?.messages).toContainEqual({
    role: "user",
    content: "Tell the Council Room a short joke.",
  });

  const log = page.getByRole("region", { name: "Event Log" });
  await expect(log).toContainText(joke, { timeout: 20_000 });
  await expect(log).toContainText("character:speak");
  await expect(log).toContainText(/"agentId":"(?:mira|orin|sable)"/);
});
