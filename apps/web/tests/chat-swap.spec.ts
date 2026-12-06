import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import type { ToolExecutionApi } from "@earendil-works/pi-durable";
import { expect, test } from "@playwright/test";
import {
  createSaucerSwap,
  type SigningCredentials,
  type SwapQuote,
  type SwapRequest,
} from "@swarmex/saucerswap";
import { createSwapTool } from "../src/agent-tools";
import { presentChatSwap } from "../src/chat/swap/chat-swap-view";
import {
  createChatSwapHandler,
  prepareChatSwap,
} from "../src/chat/swap/swap-tools";
import { AppSettings } from "../src/settings/app-settings";
import { SwapEntries } from "../src/swap/swap-entries";
import {
  createSwapSession,
  type SwapClient,
  type SwapSessionOptions,
} from "../src/swap/swap-session";
import { SigningSession } from "../src/swap-settings/signing-session";

const quote: SwapQuote = {
  from: "HBAR",
  to: "USDC",
  mode: "exact-in",
  amountIn: "0.01",
  amountOut: "0.001",
  minAmountOut: "0.000995",
  route: ["HBAR", "USDC"],
  expiresAt: "2030-01-01T00:00:00Z",
};

function setup(
  overrides: Partial<SwapClient> = {},
  options: Pick<SwapSessionOptions, "now" | "autoRefreshMs"> = {},
) {
  const signing = new SigningSession();
  signing.update("0.0.42", "page-only-secret");
  const requests: SwapRequest[] = [];
  const executions: { quote: SwapQuote; credentials: SigningCredentials }[] =
    [];
  const client = createSaucerSwap({ network: "testnet" });
  const session = new SwapEntries({
    signing,
    ...options,
    client: {
      ...client,
      quoteSwap: async (request) => {
        requests.push(request);
        return request.mode === "exact-out"
          ? {
              ...quote,
              mode: "exact-out",
              amountOut: request.amount,
              maxAmountIn: "0.01005",
            }
          : { ...quote, amountIn: request.amount };
      },
      executeQuotedSwap: async (original, credentials) => {
        executions.push({ quote: original, credentials });
        return { status: "confirmed", transactions: [] };
      },
      ...overrides,
    },
  });
  return { signing, requests, executions, session };
}

test("Swap 0.01 HBAR to USD prepares USDC and signs the original quote only after human confirmation", async () => {
  const { session, requests, executions } = setup();
  try {
    const result = await prepareChatSwap(session, {
      from: " hbar ",
      to: "usd",
      amount: "0.01",
    });
    expect(requests).toEqual([{ from: "HBAR", to: "USDC", amount: "0.01" }]);
    expect(result.status).toBe("awaiting-human-confirmation");
    expect(JSON.stringify(result)).not.toContain("page-only-secret");
    expect(executions).toEqual([]);
    expect(await session.execute(result.entryId, undefined)).toBe(false);
    const review = session.confirm(result.entryId);
    expect(await session.execute(result.entryId, review)).toBe(true);
    expect(executions).toEqual([
      {
        quote: result.quote,
        credentials: { accountId: "0.0.42", privateKey: "page-only-secret" },
      },
    ]);
    expect(executions[0].quote).toBe(result.quote);
    expect(await session.execute(result.entryId, review)).toBe(false);
    expect(executions).toHaveLength(1);
  } finally {
    session.dispose();
  }
});

test("manual swap entries retain their quote and review while browsing", async () => {
  const { session, executions } = setup();
  try {
    const request = { from: "HBAR", to: "USDC", amount: "0.01" };
    const first = await prepareChatSwap(session, request);
    const review = session.confirm(first.entryId);
    expect(review).toMatchObject({
      accountId: "0.0.42",
      quote: { amountIn: "0.01" },
    });
    const second = await prepareChatSwap(session, {
      ...request,
      amount: "0.02",
    });
    expect(session.current().entries).toHaveLength(2);
    expect(session.current().entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: first.entryId, request }),
        expect.objectContaining({
          id: second.entryId,
          request: { ...request, amount: "0.02" },
        }),
      ]),
    );
    expect(session.current().selected?.id).toBe(first.entryId);
    expect(session.current().selected?.state.confirmation).toBe(review);
    session.select(second.entryId);
    expect(session.current().selected?.state.activeQuote?.amountIn).toBe(
      "0.02",
    );
    expect(await session.execute(first.entryId, review)).toBe(false);
    expect(await session.execute(second.entryId, review)).toBe(false);
    expect(executions).toEqual([]);
    session.select(first.entryId);
    expect(await session.execute(first.entryId, review)).toBe(true);
    expect(executions.map(({ quote }) => quote.amountIn)).toEqual(["0.01"]);
    expect(session.current().selected?.state.attempt?.status).toBe("confirmed");
    session.select(second.entryId);
    expect(session.current().selected?.state.attempt).toBeUndefined();
  } finally {
    session.dispose();
  }
});

test("the selected unreviewed quote refreshes without changing another entry's review", async () => {
  let secondQuotes = 0;
  const { session } = setup(
    {
      quoteSwap: async ({ amount }) => ({
        ...quote,
        amountIn: amount,
        amountOut: amount === "0.02" && ++secondQuotes > 1 ? "0.002" : "0.001",
      }),
    },
    { autoRefreshMs: 5 },
  );
  try {
    const request = { from: "HBAR", to: "USDC", amount: "0.01" };
    const first = await prepareChatSwap(session, request);
    const review = session.confirm(first.entryId);
    const second = await prepareChatSwap(session, {
      ...request,
      amount: "0.02",
    });
    expect(second.quote.amountOut).toBe("0.001");
    session.select(second.entryId);
    await expect
      .poll(() => session.current().selected?.state.activeQuote?.amountOut)
      .toBe("0.002");

    session.select(first.entryId);
    expect(session.current().selected?.state.confirmation).toBe(review);
    expect(session.current().selected?.state.activeQuote?.amountOut).toBe(
      "0.001",
    );
  } finally {
    session.dispose();
  }
});

test("expiry and signing changes invalidate reviews even while another entry is selected", async () => {
  let now = Date.parse("2029-12-31T23:59:00Z");
  const { session, signing, executions } = setup(
    {
      quoteSwap: async (request) => ({
        ...quote,
        amountIn: request.amount,
        expiresAt:
          request.amount === "0.01" ? quote.expiresAt : "2030-01-01T00:01:00Z",
      }),
    },
    { now: () => now },
  );
  try {
    const request = { from: "HBAR", to: "USDC", amount: "0.01" };
    const first = await prepareChatSwap(session, request);
    const firstReview = session.confirm(first.entryId);
    const second = await prepareChatSwap(session, {
      ...request,
      amount: "0.02",
    });
    session.select(second.entryId);
    const secondReview = session.confirm(second.entryId);
    expect(firstReview).toBeDefined();
    expect(secondReview).toBeDefined();

    now = Date.parse("2030-01-01T00:00:00Z");
    session.select(first.entryId);
    expect(await session.execute(first.entryId, firstReview)).toBe(false);
    expect(session.current().selected?.state.confirmation).toBeUndefined();
    expect(
      session.current().entries.find(({ id }) => id === second.entryId)?.state
        .confirmation,
    ).toBe(secondReview);

    signing.update("0.0.42", "rotated-key");
    session.select(second.entryId);
    expect(session.current().selected?.state.confirmation).toBeUndefined();
    expect(await session.execute(second.entryId, secondReview)).toBe(false);
    const updatedReview = session.confirm(second.entryId);
    expect(updatedReview).toBeDefined();

    signing.update("0.0.99");
    signing.update("0.0.42");
    expect(await session.execute(second.entryId, updatedReview)).toBe(false);
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("unsupported chat assets fail without requesting a quote or signing", async () => {
  const { session, requests, executions } = setup();
  try {
    await expect(
      prepareChatSwap(session, { from: "HBAR", to: "DOGE", amount: "0.01" }),
    ).rejects.toThrow("Choose a supported testnet asset.");
    expect(requests).toEqual([]);
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("chat can quote without signing credentials and preserves exact-output terms", async () => {
  const { session, signing, requests, executions } = setup();
  try {
    signing.clearKey();
    const { entryId } = await prepareChatSwap(session, {
      from: "HBAR",
      to: "USD",
      amount: "1",
      mode: "exact-out",
      slippageBps: 100,
    });
    expect(requests).toEqual([
      {
        from: "HBAR",
        to: "USDC",
        amount: "1",
        mode: "exact-out",
        slippageBps: 100,
      },
    ]);
    expect(session.confirm(entryId)).toBeUndefined();
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("out-of-order quote responses belong to the requests that created them", async () => {
  let finishFirst!: (quote: SwapQuote) => void;
  const { session } = setup({
    quoteSwap: (request) =>
      request.amount === "0.01"
        ? new Promise((resolve) => {
            finishFirst = resolve;
          })
        : Promise.resolve({ ...quote, amountIn: "0.02" }),
  });
  try {
    const request = { from: "HBAR", to: "USDC", amount: "0.01" };
    const first = prepareChatSwap(session, request);
    const second = await prepareChatSwap(session, {
      ...request,
      amount: "0.02",
    });
    expect(session.current().selected?.state.quoteState.status).toBe("loading");
    session.select(second.entryId);
    finishFirst(quote);
    expect((await first).quote.amountIn).toBe("0.01");
    expect(session.current().selected?.state.activeQuote?.amountIn).toBe(
      "0.02",
    );
  } finally {
    session.dispose();
  }
});

test("quote failures are reported without authorizing an attempt", async () => {
  const { session, executions } = setup({
    quoteSwap: async () => {
      throw new Error("Mirror Node unavailable");
    },
  });
  try {
    await expect(
      prepareChatSwap(session, { from: "HBAR", to: "USD", amount: "0.01" }),
    ).rejects.toThrow("Mirror Node unavailable");
    expect(session.current().selected?.state.quoteState).toEqual({
      status: "error",
      message: "Mirror Node unavailable",
    });
    expect(session.current().selected?.state.canConfirm).toBe(false);
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("another entry can be reviewed but cannot submit while the same wallet is busy", async () => {
  let finish!: () => void;
  const { session, requests } = setup({
    executeQuotedSwap: async () => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return { status: "unknown", transactions: [] };
    },
  });
  try {
    const request = { from: "HBAR", to: "USD", amount: "0.01" };
    const first = await prepareChatSwap(session, request);
    const attempt = session.execute(
      first.entryId,
      session.confirm(first.entryId),
    );
    const second = await prepareChatSwap(session, {
      ...request,
      amount: "0.02",
    });
    session.select(second.entryId);
    const review = session.confirm(second.entryId);
    expect(review?.quote.amountIn).toBe("0.02");
    expect(session.current().selected?.state.canExecute).toBe(false);
    expect(await session.execute(second.entryId, review)).toBe(false);
    expect(requests).toHaveLength(2);
    finish();
    await attempt;
    expect(session.current().selected?.state.canExecute).toBe(true);
    expect(
      session.current().entries.find(({ id }) => id === first.entryId)?.state
        .attempt?.status,
    ).toBe("unknown");
  } finally {
    finish?.();
    session.dispose();
  }
});

test("createChatSwapHandler adapts SwapSession for createSwapTool", async () => {
  const { session, requests } = setup();
  try {
    const tool = createSwapTool(createChatSwapHandler(session));
    const result = await tool.execute(
      { from: "HBAR", to: "USD", amount: "0.25" },
      {} as ToolExecutionApi,
      BACKGROUND_CONTEXT,
    );
    expect(requests).toEqual([{ from: "HBAR", to: "USDC", amount: "0.25" }]);
    expect("output" in result && result.output?.[0]).toMatchObject({
      type: "text",
    });
    const text =
      "output" in result &&
      result.output?.[0]?.type === "text" &&
      result.output[0].text;
    expect(typeof text).toBe("string");
    const parsed = JSON.parse(text as string);
    expect(parsed.status).toBe("awaiting-human-confirmation");
    expect(parsed.quote.from).toBe("HBAR");
    expect(parsed.quote.to).toBe("USDC");
    expect(parsed.quote.amountIn).toBe("0.25");
  } finally {
    session.dispose();
  }
});

test("Ward-reviewed PASS quote enters as a separate manual swap without disturbing an existing manual review", async () => {
  const { session, requests, executions } = setup(
    {},
    { autoRefreshMs: 5, now: () => Date.parse("2029-12-31T23:59:00Z") },
  );
  try {
    const manual = await prepareChatSwap(session, {
      from: "HBAR",
      to: "USDC",
      amount: "0.01",
    });
    const manualConfirmation = session.confirm(manual.entryId);
    expect(manualConfirmation).toBeDefined();

    const wardQuote: SwapQuote = {
      from: "HBAR",
      to: "USDC",
      mode: "exact-in",
      amountIn: "4",
      amountOut: "95",
      minAmountOut: "94.5",
      route: ["HBAR", "USDC"],
      expiresAt: "2030-01-01T00:00:00Z",
    };

    const councilEntryId = session.addWardReview({
      accountId: "0.0.42",
      verdict: "PASS",
      rationale: "40% is within the rules.",
      quote: wardQuote,
    });
    if (!councilEntryId) throw new Error("Expected council entry ID");
    expect(session.current().entries).toHaveLength(2);
    expect(session.current().selected?.id).toBe(manual.entryId);
    expect(session.current().selected?.state.confirmation).toBe(
      manualConfirmation,
    );

    session.select(councilEntryId);
    const selected = session.current().selected;
    if (!selected) throw new Error("Expected selected council entry");
    expect(selected.state.activeQuote).toBe(wardQuote);
    expect(presentChatSwap(selected)).toEqual({
      review: {
        verdict: "PASS",
        rationale: "40% is within the rules.",
      },
      swapStatus: "Manual confirmation required",
      canReview: true,
      canConfirm: false,
    });

    // Wait past autoRefreshMs; Council quotes never auto-refresh.
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(requests).toHaveLength(1);
    expect(session.current().selected?.state.activeQuote).toBe(wardQuote);
    expect(executions).toEqual([]);

    const councilConfirmation = session.confirm(councilEntryId);
    expect(councilConfirmation).toEqual({
      accountId: "0.0.42",
      quote: wardQuote,
    });
    const reviewingSelected = session.current().selected;
    if (!reviewingSelected) throw new Error("Expected selected entry");
    expect(presentChatSwap(reviewingSelected)).toMatchObject({
      review: {
        verdict: "PASS",
        rationale: "40% is within the rules.",
      },
      swapStatus: "Manual confirmation required",
      canReview: false,
      canConfirm: true,
    });
    expect(await session.execute(councilEntryId, councilConfirmation)).toBe(
      true,
    );
    expect(executions).toHaveLength(1);
    expect(executions[0].quote).toBe(wardQuote);
    const completedSelected = session.current().selected;
    if (!completedSelected) throw new Error("Expected selected entry");
    expect(presentChatSwap(completedSelected)).toMatchObject({
      review: {
        verdict: "PASS",
        rationale: "40% is within the rules.",
      },
      swapStatus: "Swap confirmed",
      canReview: false,
      canConfirm: false,
    });
  } finally {
    session.dispose();
  }
});

test("Ward-reviewed quote ignores REJECT/missing quotes, expires without refreshing, and invalidates on wallet switch", async () => {
  let clock = Date.parse("2029-12-31T23:59:00.000Z");
  const { session, signing, requests, executions } = setup(
    {},
    { autoRefreshMs: 5, now: () => clock },
  );
  try {
    expect(
      session.addWardReview({
        accountId: "0.0.42",
        verdict: "REJECT",
        rationale: "Prohibited pair.",
        quote,
      }),
    ).toBeUndefined();
    expect(
      session.addWardReview({
        accountId: "0.0.42",
        verdict: "REVIEW_REQUIRED",
        rationale: "Missing fresh quote.",
      }),
    ).toBeUndefined();
    expect(
      session.addWardReview({
        accountId: "0.0.42",
        verdict: "PASS",
        rationale: "Already expired quote.",
        quote: { ...quote, expiresAt: new Date(clock).toISOString() },
      }),
    ).toBeUndefined();
    expect(session.current().entries).toEqual([]);

    const expiringQuote: SwapQuote = {
      ...quote,
      amountIn: "4",
      expiresAt: new Date(clock + 30).toISOString(),
    };
    const expiringId = session.addWardReview({
      accountId: "0.0.42",
      verdict: "REVIEW_REQUIRED",
      rationale: "Needs user approval.",
      quote: expiringQuote,
    });
    if (!expiringId) throw new Error("Expected expiring entry ID");
    const expiringSelected = session.current().selected;
    if (!expiringSelected) throw new Error("Expected selected expiring entry");
    expect(presentChatSwap(expiringSelected)).toEqual({
      review: {
        verdict: "REVIEW_REQUIRED",
        rationale: "Needs user approval.",
      },
      swapStatus: "Manual confirmation required",
      canReview: true,
      canConfirm: false,
    });

    clock += 35;
    await expect
      .poll(() => session.current().selected?.state.quoteState.status)
      .toBe("expired");
    expect(session.current().selected?.state.canConfirm).toBe(false);
    expect(session.confirm(expiringId)).toBeUndefined();
    const expiredSelected = session.current().selected;
    if (!expiredSelected) throw new Error("Expected selected expired entry");
    expect(presentChatSwap(expiredSelected)).toEqual({
      review: {
        verdict: "REVIEW_REQUIRED",
        rationale: "Needs user approval.",
      },
      swapStatus: "Quote expired",
      canReview: false,
      canConfirm: false,
      notice:
        "Council quote expired. Council quotes are not refreshed automatically.",
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests).toEqual([]);

    const secondQuote: SwapQuote = {
      ...quote,
      amountIn: "5",
      expiresAt: new Date(clock + 60_000).toISOString(),
    };
    const secondId = session.addWardReview({
      accountId: "0.0.42",
      verdict: "PASS",
      rationale: "Within rules.",
      quote: secondQuote,
    });
    if (!secondId) throw new Error("Expected second entry ID");
    session.select(secondId);
    const pendingReview = session.confirm(secondId);
    expect(pendingReview).toBeDefined();

    // Switching wallet away and back invalidates the Ward-reviewed entry permanently.
    signing.update("0.0.99", "other-key");
    signing.update("0.0.42", "page-only-secret");
    expect(session.current().selected?.state.walletInvalidated).toBe(true);
    expect(session.current().selected?.state.canConfirm).toBe(false);
    expect(session.confirm(secondId)).toBeUndefined();
    expect(await session.execute(secondId, pendingReview)).toBe(false);
    const invalidatedSelected = session.current().selected;
    if (!invalidatedSelected) {
      throw new Error("Expected selected invalidated entry");
    }
    expect(presentChatSwap(invalidatedSelected)).toEqual({
      review: {
        verdict: "PASS",
        rationale: "Within rules.",
      },
      swapStatus: "Wallet changed",
      canReview: false,
      canConfirm: false,
      notice:
        "The selected wallet changed since Ward's review. Confirmation is disabled.",
    });
    expect(executions).toEqual([]);
  } finally {
    session.dispose();
  }
});

test("a live Council PASS reaches signing validation with Ward's exact quote", async () => {
  const settings = new AppSettings();
  const accountId = "0.0.42";
  const rules = "Ask for approval when spending more than 0.5 HBAR.";
  settings.save(
    { baseUrl: "https://api.example.com/v1", model: "test", apiKey: "test" },
    accountId,
    "not-a-signing-key",
    false,
    { sleepSeconds: 30, wardMemory: rules, autoSpend: true },
  );
  const session = new SwapEntries({
    signing: settings.signing,
    autoSpend: settings.autoSpendPolicy,
  });
  const originalFetch = globalThis.fetch;
  const pool = "0x37814edc1ae88cf27c0c346648721fb04e7e0ae7";
  const word = (value: number) => value.toString(16).padStart(64, "0");
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith(`/accounts/${accountId}`)) {
      // Stop before any transaction can be submitted.
      return Response.json({ account: accountId, key: null });
    }
    if (url.endsWith("/contracts/0.0.2661057")) {
      return Response.json({ contract_id: "0.0.2661057", evm_address: pool });
    }
    if (url.endsWith("/contracts/call")) {
      const { to } = JSON.parse(String(init?.body));
      if (to.endsWith("1243ee")) {
        return Response.json({
          result: `0x${pool.slice(2).padStart(64, "0")}`,
        });
      }
      if (to.endsWith("1535b2")) {
        return Response.json({
          result: `0x${[600396381, 128, 160, 0, 0, 0].map(word).join("")}`,
        });
      }
    }
    throw new Error("Unexpected testnet request");
  };
  try {
    const reviewedQuote = await session.quoteForCouncil({
      from: "SAUCE",
      to: "HBAR",
      mode: "exact-in",
      amount: "315.275817",
    });
    expect(session.current().entries).toEqual([]);
    expect(
      session.addWardReview({
        accountId,
        verdict: "PASS",
        rationale: "The swap spends no HBAR.",
        quote: reviewedQuote,
        rules,
      }),
    ).toBeDefined();
    expect(session.current().selected?.state.activeQuote).toBe(reviewedQuote);
    await expect
      .poll(() => session.current().selected?.state.attempt)
      .toEqual({
        status: "failed",
        message:
          "Enter the matching ED25519 or ECDSA private key for this testnet account.",
        transactions: [],
      });
  } finally {
    globalThis.fetch = originalFetch;
    session.dispose();
  }
});

test("auto-spend executes a live PASS without disturbing manual reviews, ignores duplicates, and does not promote prior PASS or REVIEW_REQUIRED", async () => {
  const settings = new AppSettings();
  const completionConfig = {
    baseUrl: "https://api.example.com/v1",
    model: "test-model",
    apiKey: "api-key",
  };
  settings.save(completionConfig, "0.0.42", "page-only-secret", false, {
    sleepSeconds: 30,
    wardMemory: "Allow swaps up to 5 HBAR.",
    autoSpend: false,
  });

  const executions: { quote: SwapQuote; credentials: SigningCredentials }[] =
    [];
  const session = new SwapEntries({
    signing: settings.signing,
    autoSpend: settings.autoSpendPolicy,
    now: () => Date.parse("2029-12-31T23:59:00.000Z"),
    autoRefreshMs: false,
    client: {
      ...createSaucerSwap({ network: "testnet" }),
      quoteSwap: async (request) => ({
        ...quote,
        amountIn: request.amount,
      }),
      executeQuotedSwap: async (executedQuote, credentials) => {
        executions.push({ quote: executedQuote, credentials });
        return {
          status: "confirmed",
          transactions: [
            {
              step: "swap",
              status: "confirmed",
              id: "0.0.42@1700000000.000000001",
              hashscan:
                "https://hashscan.io/testnet/transaction/0.0.42@1700000000.000000001",
            },
          ],
        };
      },
    },
  });

  try {
    // 1. Pre-existing manual review stays selected and untouched.
    const manual = await prepareChatSwap(session, {
      from: "HBAR",
      to: "USDC",
      amount: "0.01",
    });
    const manualConfirmation = session.confirm(manual.entryId);

    // 2. PASS while auto-spend is OFF enters manual flow and is NOT promoted later.
    const passWhenOffQuote: SwapQuote = { ...quote, amountIn: "2" };
    const passWhenOffId = session.addWardReview({
      accountId: "0.0.42",
      verdict: "PASS",
      rationale: "Within 5 HBAR rule.",
      quote: passWhenOffQuote,
      rules: "Allow swaps up to 5 HBAR.",
    });
    expect(passWhenOffId).toBeDefined();
    expect(executions).toEqual([]);

    // Enable auto-spend for 0.0.42 now.
    settings.save(completionConfig, "0.0.42", "page-only-secret", false, {
      sleepSeconds: 30,
      wardMemory: "Allow swaps up to 5 HBAR.",
      autoSpend: true,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(executions).toEqual([]);
    const offEntry = session
      .current()
      .entries.find(({ id }) => id === passWhenOffId);
    if (!offEntry) throw new Error("Expected PASS-when-off entry");
    expect(presentChatSwap(offEntry).swapStatus).toBe(
      "Manual confirmation required",
    );

    // 3. REVIEW_REQUIRED and REJECT with auto-spend ON never auto-execute.
    const reviewId = session.addWardReview({
      accountId: "0.0.42",
      verdict: "REVIEW_REQUIRED",
      rationale: "Needs user check.",
      quote: { ...quote, amountIn: "6" },
      rules: "Allow swaps up to 5 HBAR.",
    });
    expect(reviewId).toBeDefined();
    expect(
      session.addWardReview({
        accountId: "0.0.42",
        verdict: "REJECT",
        rationale: "Prohibited.",
        quote: { ...quote, amountIn: "9" },
        rules: "Allow swaps up to 5 HBAR.",
      }),
    ).toBeUndefined();
    expect(executions).toEqual([]);

    // 4. Live PASS with auto-spend ON executes immediately without changing selection.
    const autoQuote: SwapQuote = { ...quote, amountIn: "4" };
    const autoId = session.addWardReview({
      accountId: "0.0.42",
      verdict: "PASS",
      rationale: "4 HBAR is within rules.",
      quote: autoQuote,
      rules: "Allow swaps up to 5 HBAR.",
    });
    if (!autoId) throw new Error("Expected auto entry ID");
    expect(session.current().selected?.id).toBe(manual.entryId);
    expect(session.current().selected?.state.confirmation).toBe(
      manualConfirmation,
    );

    await expect.poll(() => executions.length).toBe(1);
    expect(executions[0]).toEqual({
      quote: autoQuote,
      credentials: { accountId: "0.0.42", privateKey: "page-only-secret" },
    });
    expect(executions[0].quote).toBe(autoQuote);

    // Duplicate Ward review with the exact same quote does not re-create or re-submit.
    expect(
      session.addWardReview({
        accountId: "0.0.42",
        verdict: "PASS",
        rationale: "4 HBAR is within rules.",
        quote: autoQuote,
        rules: "Allow swaps up to 5 HBAR.",
      }),
    ).toBeUndefined();
    expect(executions).toHaveLength(1);

    const autoEntry = session.current().entries.find(({ id }) => id === autoId);
    if (!autoEntry) throw new Error("Expected auto entry");
    expect(autoEntry.state.attempt).toMatchObject({
      status: "confirmed",
      transactions: [
        {
          id: "0.0.42@1700000000.000000001",
          hashscan:
            "https://hashscan.io/testnet/transaction/0.0.42@1700000000.000000001",
        },
      ],
    });
    expect(presentChatSwap(autoEntry)).toMatchObject({
      review: { verdict: "PASS", rationale: "4 HBAR is within rules." },
      swapStatus: "Swap confirmed",
      canReview: false,
      canConfirm: false,
    });
  } finally {
    session.dispose();
  }
});

test("queued automatic PASS waits behind an active swap, hands off when free, and keeps unknown outcomes single-use with HashScan links", async () => {
  const settings = new AppSettings();
  const completionConfig = {
    baseUrl: "https://api.example.com/v1",
    model: "test-model",
    apiKey: "api-key",
  };
  settings.save(completionConfig, "0.0.42", "page-only-secret", false, {
    sleepSeconds: 30,
    wardMemory: "Allow swaps up to 5 HBAR.",
    autoSpend: true,
  });

  let finishManual!: () => void;
  let finishAuto!: () => void;
  const executions: { quote: SwapQuote; credentials: SigningCredentials }[] =
    [];
  const debuggerSession = createSwapSession({
    signing: settings.signing,
    now: () => Date.parse("2029-12-31T23:59:00.000Z"),
    autoRefreshMs: false,
    client: {
      ...createSaucerSwap({ network: "testnet" }),
      quoteSwap: async (req) => ({ ...quote, amountIn: req.amount }),
      executeQuotedSwap: async (executedQuote, credentials) => {
        executions.push({ quote: executedQuote, credentials });
        await new Promise<void>((resolve) => {
          finishManual = resolve;
        });
        return { status: "confirmed", transactions: [] };
      },
    },
  });

  const session = new SwapEntries({
    signing: settings.signing,
    autoSpend: settings.autoSpendPolicy,
    now: () => Date.parse("2029-12-31T23:59:00.000Z"),
    autoRefreshMs: false,
    client: {
      ...createSaucerSwap({ network: "testnet" }),
      quoteSwap: async (req) => ({ ...quote, amountIn: req.amount }),
      executeQuotedSwap: async (executedQuote, credentials) => {
        executions.push({ quote: executedQuote, credentials });
        await new Promise<void>((resolve) => {
          finishAuto = resolve;
        });
        return {
          status: "unknown",
          message: "Check HashScan before attempting another swap.",
          transactions: [
            {
              step: "swap",
              status: "unknown",
              id: "0.0.42@1700000000.000000099",
              hashscan:
                "https://hashscan.io/testnet/transaction/0.0.42@1700000000.000000099",
            },
          ],
        };
      },
    },
  });

  try {
    // Active Debugger swap occupies the wallet's execution slot.
    await debuggerSession.quote({ from: "HBAR", to: "USDC", amount: "0.5" });
    const debuggerRun = debuggerSession.execute(debuggerSession.confirm());
    await expect.poll(() => executions.length).toBe(1);

    const autoQuote: SwapQuote = { ...quote, amountIn: "3" };
    const autoId = session.addWardReview({
      accountId: "0.0.42",
      verdict: "PASS",
      rationale: "3 HBAR is within rules.",
      quote: autoQuote,
      rules: "Allow swaps up to 5 HBAR.",
    });
    if (!autoId) throw new Error("Expected auto entry ID");
    expect(executions).toHaveLength(1);

    const waitingEntry = session
      .current()
      .entries.find(({ id }) => id === autoId);
    if (!waitingEntry) throw new Error("Expected waiting entry");
    expect(presentChatSwap(waitingEntry)).toEqual({
      review: { verdict: "PASS", rationale: "3 HBAR is within rules." },
      swapStatus: "Waiting for active swap",
      canReview: false,
      canConfirm: false,
      notice: "Waiting for another swap on this account to finish.",
    });

    // Debugger swap completes -> queued automatic PASS submits without a click.
    finishManual();
    await debuggerRun;
    await expect.poll(() => executions.length).toBe(2);
    expect(executions[1].quote).toBe(autoQuote);

    const runningEntry = session
      .current()
      .entries.find(({ id }) => id === autoId);
    if (!runningEntry) throw new Error("Expected running entry");
    expect(presentChatSwap(runningEntry).swapStatus).toBe("Swap in progress");

    finishAuto();
    await expect
      .poll(
        () =>
          session.current().entries.find(({ id }) => id === autoId)?.state
            .attempt?.status,
      )
      .toBe("unknown");

    const unknownEntry = session
      .current()
      .entries.find(({ id }) => id === autoId);
    if (!unknownEntry) throw new Error("Expected unknown entry");
    expect(unknownEntry.state.attempt).toEqual({
      status: "unknown",
      message: "Check HashScan before attempting another swap.",
      transactions: [
        {
          step: "swap",
          status: "unknown",
          id: "0.0.42@1700000000.000000099",
          hashscan:
            "https://hashscan.io/testnet/transaction/0.0.42@1700000000.000000099",
        },
      ],
    });
    expect(presentChatSwap(unknownEntry)).toEqual({
      review: { verdict: "PASS", rationale: "3 HBAR is within rules." },
      swapStatus: "Outcome unknown",
      canReview: false,
      canConfirm: false,
      notice: "Check HashScan before attempting another swap.",
    });
    expect(executions).toHaveLength(2);
    expect(session.confirm(autoId)).toBeUndefined();
  } finally {
    finishManual?.();
    finishAuto?.();
    debuggerSession.dispose();
    session.dispose();
  }
});

for (const reason of [
  "expiry",
  "rule-change",
  "opt-in-revoked",
  "wallet-switch",
  "credential-change",
  "page-exit",
] as const) {
  test(`waiting automatic PASS skips without manual fallback on ${reason}`, async () => {
    const settings = new AppSettings();
    const completionConfig = {
      baseUrl: "https://api.example.com/v1",
      model: "test-model",
      apiKey: "api-key",
    };
    settings.save(completionConfig, "0.0.42", "page-only-secret", false, {
      sleepSeconds: 30,
      wardMemory: "Allow swaps up to 5 HBAR.",
      autoSpend: true,
    });

    let clock = Date.parse("2029-12-31T23:59:00.000Z");
    let finishFirst!: () => void;
    const executions: SwapQuote[] = [];
    const session = new SwapEntries({
      signing: settings.signing,
      autoSpend: settings.autoSpendPolicy,
      now: () => clock,
      autoRefreshMs: false,
      client: {
        ...createSaucerSwap({ network: "testnet" }),
        quoteSwap: async (req) => ({
          ...quote,
          amountIn: req.amount,
          expiresAt: new Date(clock + 180_000).toISOString(),
        }),
        executeQuotedSwap: async (executedQuote) => {
          executions.push(executedQuote);
          if (executions.length === 1) {
            await new Promise<void>((resolve) => {
              finishFirst = resolve;
            });
          }
          return { status: "confirmed", transactions: [] };
        },
      },
    });

    try {
      const manual = await prepareChatSwap(session, {
        from: "HBAR",
        to: "USDC",
        amount: "0.01",
      });
      const firstRun = session.execute(
        manual.entryId,
        session.confirm(manual.entryId),
      );
      await expect.poll(() => executions.length).toBe(1);

      const autoQuote: SwapQuote = {
        ...quote,
        amountIn: "3",
        expiresAt: new Date(clock + 50).toISOString(),
      };
      const autoId = session.addWardReview({
        accountId: "0.0.42",
        verdict: "PASS",
        rationale: "3 HBAR is within rules.",
        quote: autoQuote,
        rules: "Allow swaps up to 5 HBAR.",
      });
      if (!autoId) throw new Error("Expected auto entry ID");
      session.select(autoId);
      const waitingSelected = session.current().selected;
      if (!waitingSelected) throw new Error("Expected waiting entry");
      expect(presentChatSwap(waitingSelected).swapStatus).toBe(
        "Waiting for active swap",
      );

      switch (reason) {
        case "expiry":
          clock += 100;
          break;
        case "rule-change":
          settings.writeCouncilMemory(
            "ward",
            "0.0.42",
            "Ask for approval above 1 HBAR.",
          );
          break;
        case "opt-in-revoked":
          settings.save(completionConfig, "0.0.42", "page-only-secret", false, {
            sleepSeconds: 30,
            wardMemory: "Allow swaps up to 5 HBAR.",
            autoSpend: false,
          });
          break;
        case "wallet-switch":
          settings.signing.update("0.0.99", "other-key");
          settings.signing.update("0.0.42", "page-only-secret");
          break;
        case "credential-change":
          settings.signing.update("0.0.42", "rotated-secret");
          break;
        case "page-exit":
          session.leavePage();
          settings.restoreSigningKey();
          session.resume();
          break;
      }

      finishFirst();
      await firstRun;
      await new Promise((resolve) => setTimeout(resolve, 15));

      expect(executions).toHaveLength(1);
      const entry = session.current().selected;
      if (!entry) throw new Error("Expected selected entry");
      const presented = presentChatSwap(entry);
      expect(presented).toMatchObject({
        review: { verdict: "PASS", rationale: "3 HBAR is within rules." },
        swapStatus: "Swap skipped",
        canReview: false,
        canConfirm: false,
      });
      expect(presented.notice).toBeTruthy();
      expect(session.confirm(autoId)).toBeUndefined();
    } finally {
      finishFirst?.();
      session.dispose();
    }
  });
}

test("automatic PASS skips immediately when signing key is missing", async () => {
  const settings = new AppSettings();
  settings.save(
    {
      baseUrl: "https://api.example.com/v1",
      model: "test-model",
      apiKey: "api-key",
    },
    "0.0.42",
    "",
    false,
    {
      sleepSeconds: 30,
      wardMemory: "Allow swaps up to 5 HBAR.",
      autoSpend: true,
    },
  );
  const executions: SwapQuote[] = [];
  const session = new SwapEntries({
    signing: settings.signing,
    autoSpend: settings.autoSpendPolicy,
    now: () => Date.parse("2029-12-31T23:59:00.000Z"),
    autoRefreshMs: false,
    client: {
      ...createSaucerSwap({ network: "testnet" }),
      executeQuotedSwap: async (q) => {
        executions.push(q);
        return { status: "confirmed", transactions: [] };
      },
    },
  });
  try {
    const id = session.addWardReview({
      accountId: "0.0.42",
      verdict: "PASS",
      rationale: "Within rules.",
      quote,
      rules: "Allow swaps up to 5 HBAR.",
    });
    if (!id) throw new Error("Expected entry ID");
    expect(executions).toEqual([]);
    const skippedSelected = session.current().selected;
    if (!skippedSelected) throw new Error("Expected skipped entry");
    expect(presentChatSwap(skippedSelected)).toMatchObject({
      swapStatus: "Swap skipped",
      canReview: false,
      canConfirm: false,
      notice: "Signing key is missing for this wallet.",
    });
    expect(session.confirm(id)).toBeUndefined();
  } finally {
    session.dispose();
  }
});
