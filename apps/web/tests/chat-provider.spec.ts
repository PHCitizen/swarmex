import { expect, test } from "@playwright/test";

const baseUrl = "https://integrate.api.nvidia.com/v1";
const endpoint = `${baseUrl}/chat/completions`;

for (const input of [baseUrl, endpoint]) {
  test(`forwards one Chat Completions path for ${input}`, async ({ page }) => {
    await page.route("**/api/provider-proxy?*", async (route) => {
      const target = new URL(route.request().url()).searchParams.get("url");
      await route.fulfill({
        status: target === endpoint ? 200 : 404,
        body: target === endpoint ? "data: [DONE]\n\n" : "Not Found",
      });
    });

    await page.goto("/prototype/chat/");
    await page
      .getByLabel("API base URL or Chat Completions endpoint")
      .fill(input);
    await page.getByLabel("Model ID").fill("thinkingmachines/inkling-2-small");
    await page.getByLabel("API key").fill("test-key");
    await page.getByRole("button", { name: "Open chats" }).click();
    await page.getByRole("button", { name: "New chat" }).click();
    await page.getByLabel("Message for Chat 1").fill("Hello");

    const outgoing = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/provider-proxy",
    );
    await page.getByRole("button", { name: "Send" }).click();
    const response = await outgoing;
    expect(new URL(response.url()).searchParams.get("url")).toBe(endpoint);
    expect(response.status()).toBe(200);
  });
}

test("Pi offers roll_dice and sends its result back to the model", async ({
  page,
}) => {
  const requests: {
    tools?: { function: { name: string } }[];
    messages: { role: string; content: string; tool_call_id?: string }[];
  }[] = [];

  await page.route("**/api/provider-proxy?*", async (route) => {
    requests.push(route.request().postDataJSON());
    const first = requests.length === 1;
    const delta = first
      ? {
          tool_calls: [
            {
              index: 0,
              id: "call_dice",
              type: "function",
              function: { name: "roll_dice", arguments: "{}" },
            },
          ],
        }
      : { content: "Done rolling." };
    const chunk = {
      id: `completion-${requests.length}`,
      choices: [
        { index: 0, delta, finish_reason: first ? "tool_calls" : "stop" },
      ],
    };
    await route.fulfill({
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
    });
  });

  await page.goto("/prototype/chat/");
  await page
    .getByLabel("API base URL or Chat Completions endpoint")
    .fill(baseUrl);
  await page.getByLabel("Model ID").fill("test-model");
  await page.getByLabel("API key").fill("test-key");
  await page.getByRole("button", { name: "Open chats" }).click();
  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByLabel("Message for Chat 1").fill("Roll a die");
  await page.getByRole("button", { name: "Send" }).click();

  await expect.poll(() => requests.length).toBe(2);
  expect(requests[0].tools?.map((tool) => tool.function.name)).toContain(
    "roll_dice",
  );
  const result = requests[1].messages.find(
    (message) => message.role === "tool",
  );
  expect(result?.tool_call_id).toBe("call_dice");
  expect(result?.content).toMatch(/^[1-6]$/);
});
