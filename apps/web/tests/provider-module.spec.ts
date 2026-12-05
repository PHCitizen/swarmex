import { expect, test } from "@playwright/test";

test("the guide's lazy OpenAI adapter can load its optimized implementation", async ({
  request,
}) => {
  const runtime = await request.get("/src/chat/browser-completion-runtime.ts");
  expect(runtime.ok()).toBe(true);
  const adapterPath = (await runtime.text()).match(
    /from\s*["']([^"']*openai-completions[^"']*lazy[^"']*)["']/,
  )?.[1];
  if (!adapterPath)
    throw new Error("The guide's OpenAI adapter import is missing.");
  const adapter = await request.get(adapterPath);
  expect(adapter.ok()).toBe(true);
  const implementationPath = (await adapter.text()).match(
    /import\(["']([^"']+)["']\)/,
  )?.[1];
  if (!implementationPath)
    throw new Error("The lazy adapter's implementation import is missing.");
  const implementation = await request.get(implementationPath);
  expect(
    implementation.status(),
    `The AI adapter must load without an Outdated Optimize Dep error: ${implementationPath}`,
  ).toBe(200);
});
