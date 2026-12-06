import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import type { JournalEntry } from "../src/agents/council/journal";
import type { PaperBrokerState } from "../src/agents/council/paper-broker";

function completionChunk(content: string, finishReason: string | null = null) {
  return `data: ${JSON.stringify({
    id: "paper-fixture",
    object: "chat.completion.chunk",
    created: 1,
    model: "paper-fixture-model",
    choices: [
      {
        index: 0,
        delta: content ? { role: "assistant", content } : {},
        finish_reason: finishReason,
      },
    ],
  })}\n\n`;
}

/** Observe the app's public audit export, not its private in-memory objects. */
async function exportAudit(page: Page) {
  const button = page.getByRole("button", {
    name: "Export council journal",
    exact: true,
  });
  if (!(await button.isVisible()))
    await page.getByText("Reports and exports", { exact: true }).click();
  const downloading = page.waitForEvent("download");
  await button.click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Council journal download failed.");
  const entries: JournalEntry[] = JSON.parse(await readFile(path, "utf8"));
  const transaction = entries
    .filter(
      (entry) =>
        entry.kind === "broker" &&
        (entry.data as { state?: PaperBrokerState })?.state?.id === "council",
    )
    .at(-1);
  if (!transaction) throw new Error("Export has no paper-account transaction.");
  return {
    entries,
    account: (transaction.data as { state: PaperBrokerState }).state,
    events: entries
      .filter(
        (entry) =>
          entry.kind === "broker" &&
          (entry.data as { state?: PaperBrokerState })?.state?.id === "council",
      )
      .flatMap(
        (entry) => (entry.data as { state: PaperBrokerState }).state.events,
      ),
  };
}

test("the browser receives news through Mira and runs an approved paper trade to exit without a funded account", async ({
  page,
}) => {
  test.setTimeout(90_000);
  let releaseNews: () => void = () => {};
  const delivery = new Promise<void>((resolve) => {
    releaseNews = resolve;
  });
  const headline =
    "[Paper fixture] ETH protocol upgrade changes network fee revenue";
  const stages: string[] = [];
  let targetReached = false;
  let sent = false;

  // No external provider, signing endpoint, wallet or broker can be contacted.
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.hostname === "127.0.0.1"
      ? route.continue()
      : route.fulfill({ status: 404, body: "{}" });
  });
  await page.route("**/api/council/market", (route) => {
    const at = Date.now();
    return route.fulfill({
      json: {
        observedAt: at,
        assets: ["BTC", "ETH", "HBAR"].map((ticker) => ({
          ticker,
          bid: targetReached && ticker === "ETH" ? 121 : 99.9,
          ask: targetReached && ticker === "ETH" ? 121.1 : 100,
          observedAt: at,
          quantityStep: 0.01,
          volume24h: 1_000_000,
          open24h: 98,
          price: targetReached && ticker === "ETH" ? 121 : 100,
          closes: Array.from({ length: 24 }, (_, i) => ({
            at: at - (24 - i) * 3_600_000,
            price: 98,
          })),
          fundamentals: {
            marketCapUsd: 10_000_000,
            circulatingSupply: 100_000,
            totalSupply: null,
            observedAt: at,
            source: "coingecko",
          },
        })),
      },
    });
  });
  await page.route("**/api/news/events", async (route) => {
    await delivery;
    const body = sent
      ? ": no additional fixtures\n\n"
      : `data: ${JSON.stringify({
          type: "news:item",
          sourceUrl: "https://paper-fixture.example/feed",
          sourceDisplayName: "Paper fixture",
          articleUrl: "https://paper-fixture.example/release",
          identity: "paper-browser-1",
          title: headline,
          cursor: 1,
          publishedAt: new Date().toISOString(),
        })}\n\n`;
    sent = true;
    await route.fulfill({ contentType: "text/event-stream", body });
  });
  await page.route(/\/api\/provider-proxy\?/, async (route) => {
    const body = route.request().postDataJSON();
    const instructions = body.messages
      .filter((message: { role: string }) => message.role === "system")
      .map((message: { content: string }) => message.content)
      .join("\n");
    let role: string;
    let output: unknown;
    if (instructions.includes("You are Mira,")) {
      role = "mira-prefilter";
      output = {
        summary: "Controlled paper fixture.",
        qualifyingHeadlines: [
          {
            source: "Paper fixture",
            headline,
            whyItMatters: "The supplied fixture changes ETH fee revenue.",
          },
        ],
      };
    } else if (instructions.includes("Decide whether this item is new")) {
      role = "scout";
      output = {
        pass: true,
        tickers: ["ETH"],
        event_type: "protocol-upgrade",
        published_at: new Date().toISOString(),
        novelty_0to10: 8,
        reason: "Controlled material news fixture.",
      };
    } else if (instructions.includes("Given the supplied news")) {
      role = "analyst";
      output = {
        direction: "LONG",
        thesis: "Controlled thesis for the supplied paper fixture.",
        priced_in_pct: 20,
        horizon: "1d",
        invalidation_condition: "Fixture claim withdrawn.",
        confidence_0to1: 0.8,
      };
    } else if (instructions.includes("Find why this trade will lose")) {
      role = "skeptic";
      output = {
        verdict: "NO_OBJECTION",
        strongest_counterargument: "The effect could already be priced in.",
      };
    } else if (instructions.includes("Weigh the Analyst")) {
      role = "portfolio-manager";
      output = {
        action: "BUY",
        ticker: "ETH",
        entry_limit: 101,
        stop_loss: 90,
        take_profit: 120,
        max_hold: "1d",
        rationale: "Controlled paper-only worked example.",
      };
    } else throw new Error("Unexpected completion role in paper browser test.");
    stages.push(role);
    await route.fulfill({
      contentType: "text/event-stream",
      body: `${completionChunk(JSON.stringify(output))}${completionChunk("", "stop")}data: [DONE]\n\n`,
    });
  });

  await page.goto("/");
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await page
    .getByLabel("API base URL", { exact: true })
    .fill("https://paper-provider.invalid/v1");
  await page.getByLabel("Model", { exact: true }).fill("paper-fixture-model");
  await page
    .getByLabel("API key", { exact: true })
    .fill("fixture-only-not-a-real-key");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("button", { name: "Close settings", exact: true })
    .click();
  releaseNews();

  await page.getByRole("button", { name: /^AI Council/ }).click();
  await expect(
    page.getByRole("heading", { name: "Check the news sources" }),
  ).toBeVisible({ timeout: 45_000 });
  expect(stages).toEqual(["mira-prefilter"]);
  const beforeConfirmation = await exportAudit(page);
  expect(beforeConfirmation.account.positions).toEqual([]);
  expect(beforeConfirmation.account.orders).toEqual([]);

  await page
    .getByLabel("Source facts / fundamentals you checked")
    .fill(
      "Test actor confirms only the supplied fixture; no claim about a real company or trade.",
    );
  await page
    .getByRole("button", {
      name: "I checked the sources — confirm news",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", { name: "Approve this paper order", exact: true }),
  ).toBeVisible();
  expect(stages).toEqual([
    "mira-prefilter",
    "scout",
    "analyst",
    "skeptic",
    "portfolio-manager",
  ]);
  expect((await exportAudit(page)).account.orders).toEqual([]);

  await page
    .getByRole("button", { name: "Approve this paper order", exact: true })
    .click();
  await expect(
    page.getByText(/BUY .* ETH limit 101 \(paper, not filled\)/),
  ).toBeVisible();
  const approved = await exportAudit(page);
  expect(approved.account.orders).toHaveLength(1);
  expect(approved.account.positions).toEqual([]);

  await page.getByRole("button", { name: "Refresh data", exact: true }).click();
  await expect
    .poll(async () => (await exportAudit(page)).account.positions.length)
    .toBe(1);
  const filled = await exportAudit(page);
  expect(filled.account.positions[0]).toMatchObject({
    ticker: "ETH",
    quantity: 4.43,
  });
  expect(filled.account.positions[0].entry).toBeCloseTo(100.05, 6);
  expect(filled.account.orders).toEqual([]);

  targetReached = true;
  await page.getByRole("button", { name: "Refresh data", exact: true }).click();
  await expect
    .poll(async () => (await exportAudit(page)).account.positions.length)
    .toBe(0);
  const closed = await exportAudit(page);
  expect(
    closed.events
      .filter((event) => event.kind === "fill")
      .map((event) => event.data.action),
  ).toEqual(["BUY", "SELL"]);
  expect(closed.account.cash).toBeCloseTo(10091.511501515, 6);
  expect(closed.account.fees).toBeCloseTo(0.978983485, 6);
  expect(closed.account.modelCosts).toBeCloseTo(0.05, 6);
  expect(closed.entries.some((entry) => entry.kind === "confirmation")).toBe(
    true,
  );
  expect(closed.entries.some((entry) => entry.kind === "approval")).toBe(true);

  // A page reload restores the same virtual account, not a fresh $10,000.
  await page.reload();
  await page.getByRole("button", { name: /^AI Council/ }).click();
  const restored = await exportAudit(page);
  expect(restored.account.cash).toBeCloseTo(closed.account.cash, 6);
  expect(restored.account.positions).toEqual([]);
  expect(stages).toHaveLength(5);
});
