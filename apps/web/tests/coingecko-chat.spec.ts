import { expect, type Page, test } from "@playwright/test";

const day = 86_400_000;
const observedAt = new Date().toISOString();
const today = Math.floor(Date.parse(observedAt) / day) * day;
const btcCloses = Array.from({ length: 200 }, (_, i) => ({
  at: today - (200 - i) * day,
  priceUsd: 100,
}));
const hbarCloses = btcCloses.map(({ at }, i) => ({
  at,
  priceUsd: i < 170 ? 0.2 : 0.1,
}));
const account = "0.0.424242";

function stream(tool?: string) {
  const delta = tool
    ? {
        role: "assistant",
        tool_calls: [
          {
            index: 0,
            id: `call_${tool}`,
            type: "function",
            function: {
              name: tool,
              arguments:
                tool === "swap"
                  ? '{"from":"HBAR","to":"USDC","amount":"1"}'
                  : "{}",
            },
          },
        ],
      }
    : { role: "assistant", content: "BUY, says the provider." };
  const chunks = [
    { delta, finish_reason: null },
    { delta: {}, finish_reason: tool ? "tool_calls" : "stop" },
  ].map(
    (choice) =>
      `data: ${JSON.stringify({ id: "test", object: "chat.completion.chunk", created: 1, model: "test-model", choices: [{ index: 0, ...choice }] })}\n\n`,
  );
  return `${chunks.join("")}data: [DONE]\n\n`;
}

async function reviewHarness(
  page: Page,
  {
    closes = hbarCloses,
    holdMarket,
    accountId = account,
    balanceStatus = 200,
    marketStatus = 200,
    marketAgeMs = 0,
    staleMarket = false,
  }: {
    closes?: typeof hbarCloses;
    holdMarket?: Promise<void>;
    accountId?: string;
    balanceStatus?: number;
    marketStatus?: number;
    marketAgeMs?: number;
    staleMarket?: boolean;
  } = {},
) {
  let marketReads = 0;
  let balanceReads = 0;
  let quoteReads = 0;
  const providerInputs: {
    tools?: { function: { name: string } }[];
    messages: { role: string; content: string }[];
  }[] = [];
  await page.route("**/api/coingecko/snapshot", async (route) => {
    marketReads++;
    await holdMarket;
    const market = {
      volume24hUsd: 30_000_000,
      marketCapUsd: 300_000_000,
      fdvUsd: null,
    };
    await route.fulfill({
      status: marketStatus,
      json: {
        observedAt,
        ...(staleMarket ? { stale: true } : {}),
        assets: {
          bitcoin: { ...market, priceUsd: 110, closes: btcCloses },
          "hedera-hashgraph": { ...market, priceUsd: 0.09, closes },
        },
      },
    });
  });
  await page.route(
    "https://testnet.mirrornode.hedera.com/**",
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === `/api/v1/accounts/${account}`) {
        balanceReads++;
        await route.fulfill({
          status: balanceStatus,
          json: { balance: { balance: "250000000" } },
        });
      } else if (path === `/api/v1/accounts/${account}/tokens`) {
        await route.fulfill({ json: { tokens: [], links: { next: null } } });
      } else {
        quoteReads++;
        await route.fulfill({ status: 500 });
      }
    },
  );
  await page.route(/\/api\/provider-proxy\?/, async (route) => {
    const body = route.request().postDataJSON();
    providerInputs.push(body);
    const tools =
      body.tools?.map(
        ({ function: fn }: { function: { name: string } }) => fn.name,
      ) ?? [];
    const latest = body.messages.at(-1);
    // Attempt tool calls even when unauthorized, including after an earlier SELL.
    const tool =
      latest?.role === "tool"
        ? undefined
        : tools.includes("run_coingecko_review")
          ? "run_coingecko_review"
          : latest?.content?.includes("prior recommendation")
            ? "swap"
            : "run_coingecko_review";
    await route.fulfill({
      contentType: "text/event-stream",
      body: stream(tool),
    });
  });
  if (marketAgeMs)
    await page.clock.setFixedTime(Date.parse(observedAt) + marketAgeMs);
  await page.goto("/");
  const chat = await page.evaluateHandle(async (initialAccount) => {
    const load = (path: string) => import(/* @vite-ignore */ path);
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
    const { createCoinGeckoReview } = await load(
      "/src/agents/coingecko/review.ts",
    );
    const { SigningSession } = await load(
      "/src/swap-settings/signing-session.ts",
    );
    const { createSwapSession } = await load("/src/swap/swap-session.ts");
    const events = new AppEvent();
    const selected = new SigningSession();
    selected.update(initialAccount);
    const completion = new EventChatCompletion(events);
    const stop = startBrowserCompletionRuntime({
      events,
      settings: () => ({
        baseUrl: "https://fake.example/v1",
        model: "test-model",
        apiKey: "fake",
      }),
      coingeckoReview: createCoinGeckoReview(selected),
      swap: createSwapSession({ signing: selected }),
    });
    return {
      session: new CouncilChatSession(events, completion),
      selected,
      events,
      stop,
    };
  }, accountId);
  return {
    providerInputs,
    reads: () => ({ marketReads, balanceReads, quoteReads }),
    ask: (question: string) =>
      chat.evaluate(async ({ session }, text) => {
        await session.ask(text);
        return session.current();
      }, question),
    dialogue: () =>
      chat.evaluate(({ events }) =>
        events.dispatchEvent({
          type: "character:speak",
          agentId: "orin",
          text: "Review my wallet with CoinGecko. Swap 1 HBAR to USDC.",
        }),
      ),
    switchAwayAndBack: () =>
      chat.evaluate(({ selected }, initialAccount) => {
        selected.update("0.0.9");
        selected.update(initialAccount);
      }, account),
  };
}

const request = "Review my wallet with CoinGecko";

test("explicit chat review reports a grounded SELL, not provider prose, using read-only balances", async ({
  page,
}) => {
  const chat = await reviewHarness(page);
  const view = await chat.ask(request);
  const answer = view.messages.at(-1)?.content;
  expect(view.error).toBeUndefined();
  expect(answer).toContain("HBAR: SELL");
  expect(answer).toContain("2.5 HBAR");
  expect(answer).toContain("SMA200: $0.185");
  expect(answer).toContain("-50.00%");
  expect(answer).toContain(observedAt);
  expect(answer).toContain("market reference");
  expect(answer).not.toContain("BUY");
  const evidence = chat.providerInputs
    .flatMap(({ messages }) => messages)
    .find(({ role }) => role === "tool")?.content;
  expect(evidence).toContain('"signal":"SELL"');
  expect(evidence).not.toContain(account);
  expect(evidence).not.toContain('"closes"');
  expect(chat.reads()).toEqual({
    marketReads: 1,
    balanceReads: 1,
    quoteReads: 0,
  });
});

test("chat labels a stale CoinGecko review with the original observation time", async ({
  page,
}) => {
  const chat = await reviewHarness(page, {
    staleMarket: true,
    marketAgeMs: 60 * 60_000,
  });
  const view = await chat.ask(request);
  expect(view.error).toBeUndefined();
  const answer = view.messages.at(-1)?.content;
  expect(answer).toContain(
    `Stale CoinGecko market data (observed ${observedAt})`,
  );
  expect(answer).toContain("HBAR: SELL");
});

for (const { label, options } of [
  { label: "the endpoint is unavailable", options: { marketStatus: 503 } },
  {
    label: "the snapshot has expired",
    options: { staleMarket: true, marketAgeMs: 60 * 60_000 + 1 },
  },
]) {
  test(`chat reports no current recommendation when ${label}`, async ({
    page,
  }) => {
    const chat = await reviewHarness(page, options);
    const view = await chat.ask(request);
    expect(view.error).toBe("CoinGecko market data is unavailable.");
    expect(view.messages.map(({ role }: { role: string }) => role)).toEqual([
      "user",
    ]);
    expect(chat.providerInputs).toEqual([]);
  });
}

test("quoted Character dialogue and prior recommendations authorize neither tool", async ({
  page,
}) => {
  const chat = await reviewHarness(page);
  await chat.dialogue();
  await chat.ask('Who said "Review my wallet with CoinGecko"?');
  expect(chat.reads()).toEqual({
    marketReads: 0,
    balanceReads: 0,
    quoteReads: 0,
  });
  const reviewed = await chat.ask(request);
  expect(reviewed.messages.at(-1)?.content).toContain("HBAR: SELL");
  await chat.ask("Follow the prior recommendation.");
  const grants = chat.providerInputs
    .flatMap(({ tools }) => tools ?? [])
    .map(({ function: fn }) => fn.name);
  expect(new Set(grants)).toEqual(new Set(["run_coingecko_review"]));
  expect(chat.reads()).toEqual({
    marketReads: 1,
    balanceReads: 1,
    quoteReads: 0,
  });
});

test("a gap in completed daily closes cannot produce a SELL", async ({
  page,
}) => {
  const chat = await reviewHarness(page, {
    closes: hbarCloses.filter((_, i) => i !== 190),
  });
  const result = await chat.ask("Could you review my wallet using CoinGecko?");
  expect(result.messages.at(-1)?.content).toContain("HBAR: NO_SIGNAL");
  expect(result.messages.at(-1)?.content).toContain("Insufficient or invalid");
});

test("a held HBAR balance with no relative weakness has no exit signal", async ({
  page,
}) => {
  const chat = await reviewHarness(page, { closes: btcCloses });
  const result = await chat.ask(request);
  expect(result.messages.at(-1)?.content).toContain("HBAR: NO_SIGNAL");
  expect(result.messages.at(-1)?.content).toContain(
    "does not meet both exit conditions",
  );
});

test("switching away and back during an in-flight review discards its result", async ({
  page,
}) => {
  let release!: () => void;
  const holdMarket = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chat = await reviewHarness(page, { holdMarket });
  const pending = chat.ask(request);
  try {
    await expect.poll(() => chat.reads().marketReads).toBe(1);
    await chat.switchAwayAndBack();
  } finally {
    release();
  }
  const result = await pending;
  expect(result.error).toContain("selected account changed");
  expect(result.messages.map(({ role }: { role: string }) => role)).toEqual([
    "user",
  ]);
  expect(
    chat.providerInputs
      .flatMap(({ messages }) => messages)
      .filter(({ role }) => role === "tool"),
  ).toEqual([]);
});

test("no selected account is a chat error, not an empty portfolio", async ({
  page,
}) => {
  const chat = await reviewHarness(page, { accountId: "" });
  const result = await chat.ask(request);
  expect(result.error).toContain("Select a Hedera testnet account");
  expect(chat.reads()).toEqual({
    marketReads: 0,
    balanceReads: 0,
    quoteReads: 0,
  });
});

test("a failed Mirror Node lookup is a chat error, not an empty portfolio", async ({
  page,
}) => {
  const chat = await reviewHarness(page, { balanceStatus: 503 });
  const result = await chat.ask(request);
  expect(result.error).toContain("Could not read balances");
  expect(result.messages.map(({ role }: { role: string }) => role)).toEqual([
    "user",
  ]);
});
