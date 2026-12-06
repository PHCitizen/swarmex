import { expect, test } from "@playwright/test";
import type {
  SigningCredentials,
  SwapQuote,
  SwapRequest,
} from "@swarmex/saucerswap";
import { createSwapSession, type SwapClient } from "../src/swap/swap-session";
import { SigningSession } from "../src/swap-settings/signing-session";

function makeQuote(
  overrides: Partial<Extract<SwapQuote, { mode: "exact-in" }>> = {},
): SwapQuote {
  return {
    from: "HBAR",
    to: "SAUCE",
    mode: "exact-in",
    amountIn: "0.01",
    amountOut: "0.1",
    minAmountOut: "0.0995",
    route: ["HBAR", "SAUCE"],
    expiresAt: "2030-01-01T00:03:00.000Z",
    ...overrides,
  };
}

function createFakeClient(overrides: Partial<SwapClient> = {}): SwapClient {
  return {
    supportedAssets: Object.freeze([
      Object.freeze({
        symbol: "HBAR",
        id: "0.0.0",
        decimals: 8,
        native: true,
      }),
      Object.freeze({
        symbol: "SAUCE",
        id: "0.0.1183558",
        decimals: 6,
        native: false,
      }),
      Object.freeze({
        symbol: "USDC",
        id: "0.0.456858",
        decimals: 6,
        native: false,
      }),
    ]) as unknown as SwapClient["supportedAssets"],
    maxTransactionFeeHbar: 2,
    quoteSwap: async () => makeQuote(),
    executeQuotedSwap: async () => ({
      status: "confirmed",
      transactions: [],
    }),
    ...overrides,
  };
}

test("createSwapSession exposes quote -> confirmation -> execute flow and blocks unconfirmed execution", async () => {
  const signing = new SigningSession();
  const executed: { quote: SwapQuote; credentials: SigningCredentials }[] = [];
  const issued = makeQuote();

  const session = createSwapSession({
    signing,
    now: () => Date.parse("2030-01-01T00:00:00.000Z"),
    autoRefreshMs: false,
    client: createFakeClient({
      quoteSwap: async () => issued,
      executeQuotedSwap: async (quote, credentials) => {
        executed.push({ quote, credentials });
        return { status: "confirmed", transactions: [] };
      },
    }),
  });

  try {
    expect(session.current().quoteState).toEqual({ status: "idle" });
    expect(session.current().canConfirm).toBe(false);
    expect(session.current().canExecute).toBe(false);

    // Quote without credentials works, but confirmation is blocked until signed in.
    const quote = await session.quote({
      from: "HBAR",
      to: "SAUCE",
      amount: "0.01",
    });
    expect(quote).toBe(issued);
    expect(session.current().activeQuote).toBe(issued);
    expect(session.current().canConfirm).toBe(false);
    expect(await session.execute()).toBe(false);

    // Configure credentials -> canConfirm becomes true.
    signing.update("0.0.42", "page-only-secret");
    expect(session.current().canConfirm).toBe(true);
    expect(session.current().canExecute).toBe(false);

    // Execution still fails before confirmation is requested.
    expect(await session.execute()).toBe(false);
    expect(executed).toEqual([]);

    // Request confirmation -> canExecute becomes true.
    const confirmation = session.confirm();
    expect(confirmation).toEqual({ accountId: "0.0.42", quote: issued });
    expect(session.current().confirmation).toBe(confirmation);
    expect(session.current().canExecute).toBe(true);

    // Execute with active confirmation.
    expect(await session.execute(confirmation)).toBe(true);
    expect(executed).toEqual([
      {
        quote: issued,
        credentials: { accountId: "0.0.42", privateKey: "page-only-secret" },
      },
    ]);
    expect(session.current().attempt).toEqual({
      status: "confirmed",
      transactions: [],
    });
    expect(session.current().confirmation).toBeUndefined();
    expect(session.current().canConfirm).toBe(false);
  } finally {
    session.dispose();
  }
});

test("an active wallet slot follows the submitted account, not the current signing settings", async () => {
  const signing = new SigningSession();
  signing.update("0.0.42", "first-key");
  let finish!: () => void;
  const held = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const submitted: string[] = [];
  const client = createFakeClient({
    executeQuotedSwap: async (_quote, { accountId }) => {
      submitted.push(accountId);
      if (submitted.length === 1) await held;
      return { status: "confirmed", transactions: [] };
    },
  });
  const options = { client, signing, autoRefreshMs: false as const };
  const first = createSwapSession(options);
  const second = createSwapSession(options);
  let attempt: Promise<boolean> | undefined;
  try {
    const request = { from: "HBAR", to: "SAUCE", amount: "0.01" } as const;
    await first.quote(request);
    await second.quote(request);
    attempt = first.execute(first.confirm());
    expect(await second.execute(second.confirm())).toBe(false);

    signing.update("0.0.99", "second-key");
    expect(await second.execute(second.confirm())).toBe(true);
    expect(submitted).toEqual(["0.0.42", "0.0.99"]);

    signing.update("0.0.42", "first-key");
    await second.quote(request);
    const review = second.confirm();
    expect(await second.execute(review)).toBe(false);
    finish();
    expect(await attempt).toBe(true);
    expect(await second.execute(review)).toBe(true);
    expect(submitted).toEqual(["0.0.42", "0.0.99", "0.0.42"]);
  } finally {
    finish();
    await attempt;
    first.dispose();
    second.dispose();
  }
});

test("auto-update refreshes active quotes without losing the visible quote, and pauses during confirmation", async () => {
  let count = 0;
  const requests: SwapRequest[] = [];
  const session = createSwapSession({
    now: () => Date.parse("2030-01-01T00:00:00.000Z"),
    autoRefreshMs: 25,
    client: createFakeClient({
      quoteSwap: async (request) => {
        requests.push(request);
        count++;
        return makeQuote({ amountOut: `0.${count}` });
      },
    }),
  });
  session.setAccount("0.0.42");
  session.setKey("page-only-secret");

  try {
    await session.quote({ from: "HBAR", to: "SAUCE", amount: "0.01" });
    expect(session.current().activeQuote?.amountOut).toBe("0.1");

    // Wait for background auto-refresh to update quote at least once.
    await expect
      .poll(() =>
        Number(session.current().activeQuote?.amountOut.split(".")[1]),
      )
      .toBeGreaterThanOrEqual(2);
    expect(session.current().quoteState.status).toBe("quoted");

    // Open confirmation -> auto-refresh pauses so the reviewed quote stays stable.
    const reviewed = session.confirm();
    expect(reviewed).toBeDefined();
    const requestsAtConfirm = requests.length;
    await new Promise((resolve) => setTimeout(resolve, 75));
    expect(requests.length).toBe(requestsAtConfirm);
    expect(session.current().activeQuote).toBe(reviewed?.quote);

    // Cancel confirmation -> auto-refresh resumes.
    session.cancelConfirmation();
    expect(session.current().confirmation).toBeUndefined();
    await expect.poll(() => requests.length).toBeGreaterThan(requestsAtConfirm);
  } finally {
    session.dispose();
  }
});

test("a refresh already in flight cannot replace the terms opened for review", async () => {
  const issued = makeQuote();
  let finishRefresh!: (quote: SwapQuote) => void;
  let refreshStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    refreshStarted = resolve;
  });
  let quoting = false;
  const session = createSwapSession({
    now: () => Date.parse("2030-01-01T00:00:00Z"),
    autoRefreshMs: 1,
    client: createFakeClient({
      quoteSwap: async () => {
        if (!quoting) {
          quoting = true;
          return issued;
        }
        return new Promise((resolve) => {
          finishRefresh = resolve;
          refreshStarted();
        });
      },
    }),
  });
  session.setAccount("0.0.42");
  session.setKey("page-only-key");
  try {
    await session.quote({ from: "HBAR", to: "SAUCE", amount: "0.01" });
    await started;
    const review = session.confirm();
    expect(review?.quote).toBe(issued);
    finishRefresh(makeQuote({ amountOut: "0.125" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(session.current().confirmation).toBe(review);
    expect(session.current().activeQuote).toBe(issued);
    expect(await session.execute(review)).toBe(true);
  } finally {
    session.dispose();
  }
});

test("quote transitions to expired automatically at its deadline when polling is disabled", async () => {
  let clock = Date.parse("2030-01-01T00:00:00.000Z");
  const expiresAt = new Date(clock + 30).toISOString();
  const session = createSwapSession({
    now: () => clock,
    autoRefreshMs: false,
    client: createFakeClient({
      quoteSwap: async () => makeQuote({ expiresAt }),
    }),
  });

  try {
    await session.quote({ from: "HBAR", to: "SAUCE", amount: "0.01" });
    expect(session.current().quoteState.status).toBe("quoted");

    clock += 35;
    await expect
      .poll(() => session.current().quoteState.status)
      .toBe("expired");
    expect(session.current().activeQuote).toBeUndefined();
  } finally {
    session.dispose();
  }
});

test("changing terms or credentials invalidates confirmation and blocks stale execution", async () => {
  const signing = new SigningSession();
  signing.update("0.0.42", "secret");
  let version = 0;
  const session = createSwapSession({
    signing,
    now: () => Date.parse("2030-01-01T00:00:00.000Z"),
    autoRefreshMs: false,
    client: createFakeClient({
      quoteSwap: async () => makeQuote({ amountOut: `0.${++version}` }),
    }),
  });

  try {
    await session.quote({ from: "HBAR", to: "SAUCE", amount: "0.01" });
    const firstConfirmation = session.confirm();
    expect(firstConfirmation).toBeDefined();

    // Editing account invalidates confirmation without clearing the valid quote.
    signing.update("0.0.43");
    expect(session.current().confirmation).toBeUndefined();
    expect(session.current().activeQuote?.amountOut).toBe("0.1");
    expect(await session.execute(firstConfirmation)).toBe(false);

    // Re-confirming, then requesting a new quote invalidates the old confirmation.
    const secondConfirmation = session.confirm();
    expect(secondConfirmation?.accountId).toBe("0.0.43");
    await session.quote({ from: "HBAR", to: "SAUCE", amount: "0.02" });
    expect(session.current().confirmation).toBeUndefined();
    expect(await session.execute(secondConfirmation)).toBe(false);

    // clearQuote resets to idle.
    session.clearQuote();
    expect(session.current().quoteState).toEqual({ status: "idle" });
    expect(session.current().activeQuote).toBeUndefined();
  } finally {
    session.dispose();
  }
});

test("useSwapSession hook drives quote, auto-update, confirmation, and execution in React", async ({
  page,
}) => {
  await page.goto("/");

  const result = await page.evaluate(async () => {
    const load = (specifier: string) => import(specifier);
    const reactMod = await load("/node_modules/.vite/deps/react.js");
    const reactDomMod = await load(
      "/node_modules/.vite/deps/react-dom_client.js",
    );
    const React = reactMod.default ?? reactMod;
    const ReactDOMClient = reactDomMod.default ?? reactDomMod;
    const { useSwapSession } = await load("/src/swap/use-swap-session.ts");
    const { SigningSession } = await load(
      "/src/swap-settings/signing-session.ts",
    );

    const signing = new SigningSession();
    signing.update("0.0.42", "hook-secret");

    let quoteCount = 0;
    const executed: string[] = [];
    const client = {
      supportedAssets: [
        { symbol: "HBAR", id: "0.0.0", decimals: 8, native: true },
        { symbol: "USDC", id: "0.0.456858", decimals: 6, native: false },
      ],
      maxTransactionFeeHbar: 2,
      quoteSwap: async (req: { amount: string }) => {
        quoteCount++;
        return {
          from: "HBAR",
          to: "USDC",
          mode: "exact-in",
          amountIn: req.amount,
          amountOut: `${quoteCount}.0`,
          minAmountOut: `${quoteCount}.0`,
          route: ["HBAR", "USDC"],
          expiresAt: "2030-01-01T00:03:00.000Z",
        };
      },
      executeQuotedSwap: async (quote: { amountOut: string }) => {
        executed.push(quote.amountOut);
        return { status: "confirmed", transactions: [] };
      },
    };

    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = ReactDOMClient.createRoot(host);

    let latest: ReturnType<typeof useSwapSession> | undefined;
    function Harness({ amount }: { amount: string }) {
      const swap = useSwapSession({
        signing,
        client: client as never,
        autoRefreshMs: 25,
        request: { from: "HBAR", to: "USDC", amount },
      });
      latest = swap;
      return React.createElement(
        "div",
        { "data-testid": "status" },
        swap.quoteState.status,
      );
    }

    root.render(React.createElement(Harness, { amount: "1" }));
    const deadline = Date.now() + 2_000;
    while (quoteCount < 2 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 15));
    }

    const countAfterAutoRefresh = quoteCount;
    const confirmation = latest?.confirm();
    const executedResult = await latest?.execute(confirmation);
    while (latest?.attempt?.status === "running" && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 10));
    }

    const finalAttempt = latest?.attempt;
    root.unmount();
    host.remove();

    return {
      countAfterAutoRefresh,
      executedResult,
      executed,
      finalAttempt,
    };
  });

  expect(result.countAfterAutoRefresh).toBeGreaterThanOrEqual(2);
  expect(result.executedResult).toBe(true);
  expect(result.executed).toHaveLength(1);
  expect(result.finalAttempt).toEqual({
    status: "confirmed",
    transactions: [],
  });
});
