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
