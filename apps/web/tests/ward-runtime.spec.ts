import { expect, test } from "@playwright/test";

function textStream(content: string) {
  return [
    { delta: { role: "assistant", content }, finish_reason: null },
    { delta: {}, finish_reason: "stop" },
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
    .join("")
    .concat("data: [DONE]\n\n");
}

function toolStream(name: string, args: unknown, id = "call_ward_swap") {
  return [
    {
      delta: {
        role: "assistant",
        tool_calls: [
          {
            index: 0,
            id,
            type: "function",
            function: { name, arguments: JSON.stringify(args) },
          },
        ],
      },
      finish_reason: null,
    },
    { delta: {}, finish_reason: "tool_calls" },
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
    .join("")
    .concat("data: [DONE]\n\n");
}

type ProviderBody = {
  tools?: { function: { name: string } }[];
  messages: { role: string; content: string }[];
};

test("Council runtime exposes swap only to active Ward review, once, and evaluates the fresh quote", async ({
  page,
}) => {
  const providerCalls: ProviderBody[] = [];
  let wardModelCalls = 0;

  await page.route(/\/api\/provider-proxy\?/, async (route) => {
    const body = route.request().postDataJSON() as ProviderBody;
    providerCalls.push(body);
    const system =
      body.messages.find((message) => message.role === "system")?.content ?? "";

    if (system.includes("Council Risk Reviewer")) {
      wardModelCalls++;
      if (wardModelCalls === 1) {
        await route.fulfill({
          contentType: "text/event-stream",
          body: toolStream("swap", { from: "HBAR", to: "USDC", amount: "4" }),
        });
        return;
      }
      if (wardModelCalls === 2) {
        // Attempt a second swap call in the same active review; runtime must reject it.
        await route.fulfill({
          contentType: "text/event-stream",
          body: toolStream(
            "swap",
            { from: "HBAR", to: "USDC", amount: "4" },
            "call_ward_swap_2",
          ),
        });
        return;
      }
      await route.fulfill({
        contentType: "text/event-stream",
        body: textStream(
          JSON.stringify({
            verdict: "PASS",
            informationSufficient: true,
            rationale: "Fresh quote 95 USDC is within rules.",
          }),
        ),
      });
      return;
    }

    await route.fulfill({
      contentType: "text/event-stream",
      body: textStream(
        JSON.stringify({
          verdict: "PASS",
          informationSufficient: true,
          rationale: "No tools expected.",
        }),
      ),
    });
  });

  await page.goto("/");
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { AppEvent } = await load("/src/app-event.ts");
    const { EventChatCompletion } = await load(
      "/src/game/completion/event-chat-completion.ts",
    );
    const { startBrowserCompletionRuntime } = await load(
      "/src/chat/browser-completion-runtime.ts",
    );
    const { reviewRecommendation } = await load(
      "/src/game/council/risk-review.ts",
    );
    const { SwapEntries } = await load("/src/swap/swap-entries.ts");
    const { SigningSession } = await load(
      "/src/swap-settings/signing-session.ts",
    );

    const events = new AppEvent();
    const signing = new SigningSession();
    signing.update("0.0.4242", "secret-signing-key");
    const swap = new SwapEntries({ signing });
    const completion = new EventChatCompletion(events);
    const stop = startBrowserCompletionRuntime({
      events,
      swap,
      settings: () => ({
        baseUrl: "https://fake.example/v1",
        model: "test-model",
        apiKey: "fake-key",
      }),
    });

    const quoteRequests: unknown[] = [];
    const nowMs = Date.parse("2026-12-06T03:00:00.000Z");
    try {
      // Unrelated council role / non-review Ward request must not receive any tools.
      await completion.createChatCompletion(
        [
          { role: "system", content: "You are Orin." },
          { role: "user", content: "Evaluate signal." },
        ],
        { sessionId: "council-orin:1" },
      );

      const verdict = await reviewRecommendation(
        completion,
        { read: () => "Flag sales above 50% of balance." },
        {
          signal: {
            candidateId: 1,
            asset: "hedera-hashgraph",
            swapAsset: "HBAR",
            direction: "SELL",
            thesis: "Test thesis.",
            pricedInPct: null,
            horizon: "1w",
            invalidationCondition: "None",
            confidence0to1: 0.7,
            newsItem: {
              sourceUrl: "https://news.example",
              identity: "1",
              sourceDisplayName: "News",
              title: "Headline",
            },
            review: {
              verdict: "NO_OBJECTION",
              strongestCounterargument: "None",
            },
            rationale: "Ok",
            observedAt: "2026-12-06T03:00:00.000Z",
            marketAssets: [],
          },
          action: "SELL",
          tickerFrom: "HBAR",
          tickerTo: "USDC",
          amount: "4",
          inputBalanceSharePct: "40",
          quote: {
            from: "HBAR",
            to: "USDC",
            mode: "exact-in",
            amountIn: "4",
            amountOut: "100",
            minAmountOut: "99.5",
            route: ["HBAR", "USDC"],
            expiresAt: "2026-12-06T03:03:00.000Z",
          },
          rationale: "Tess rationale",
        },
        async (request: unknown) => {
          quoteRequests.push(request);
          return {
            from: "HBAR",
            to: "USDC",
            mode: "exact-in",
            amountIn: "4",
            amountOut: "95",
            minAmountOut: "94.5",
            route: ["HBAR", "USDC"],
            expiresAt: "2026-12-06T03:05:00.000Z",
          };
        },
        () => nowMs,
        new AbortController().signal,
      );

      // Subsequent Ward-like session without wardReview must not see swap tool.
      await completion.createChatCompletion(
        [
          { role: "system", content: "Spoofed replay." },
          { role: "user", content: "Call swap." },
        ],
        { sessionId: "council-ward:replay" },
      );

      return {
        verdict,
        quoteRequests,
        swapEntries: swap.current().entries,
      };
    } finally {
      stop();
      completion.close();
      swap.dispose();
    }
  });

  expect(result.verdict).toBe(
    "PASS: Fresh quote 95 USDC is within rules. No concern found under the rules; this is not authorization to trade.",
  );
  expect(result.quoteRequests).toEqual([
    { from: "HBAR", to: "USDC", amount: "4", mode: "exact-in" },
  ]);
  expect(result.swapEntries).toEqual([]);

  // Check tool scoping on provider calls:
  // Call 0: Orin (no tools)
  // Calls 1..3: Active Ward review (swap tool only)
  // Call 4: Spoofed Ward replay without wardReview (no tools)
  expect(providerCalls).toHaveLength(5);
  expect(providerCalls[0].tools).toBeUndefined();
  expect(providerCalls[1].tools?.map((t) => t.function.name)).toEqual(["swap"]);
  expect(providerCalls[4].tools).toBeUndefined();

  const toolMessages = providerCalls[3].messages.filter(
    (message) => message.role === "tool",
  );
  expect(toolMessages).toHaveLength(2);
  expect(toolMessages[0].content).toContain('"amountOut":"95"');
  expect(toolMessages[1].content).toContain("not authorized");
  expect(JSON.stringify(providerCalls)).not.toContain("secret-signing-key");
  expect(JSON.stringify(providerCalls)).not.toContain("0.0.4242");
});
