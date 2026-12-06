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
import { SwapEntries } from "../src/swap/swap-entries";
import type { SwapClient, SwapSessionOptions } from "../src/swap/swap-session";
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
