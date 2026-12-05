import { expect, test } from "@playwright/test";
import {
  createSaucerSwap,
  type SigningCredentials,
  type SwapQuote,
  type SwapRequest,
} from "@swarmex/saucerswap";
import { ChatSwapSession } from "../src/swap/chat-swap-session";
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

function setup(overrides: Partial<ReturnType<typeof createSaucerSwap>> = {}) {
  const signing = new SigningSession();
  signing.update("0.0.42", "page-only-secret");
  const requests: SwapRequest[] = [];
  const executions: { quote: SwapQuote; credentials: SigningCredentials }[] =
    [];
  const client = createSaucerSwap({ network: "testnet" });
  const session = new ChatSwapSession(signing, {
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
  });
  return { signing, requests, executions, session };
}

test("Swap 0.01 HBAR to USD prepares USDC and signs the original quote only after human confirmation", async () => {
  const { session, requests, executions } = setup();
  const result = await session.prepare({
    from: " hbar ",
    to: "usd",
    amount: "0.01",
  });
  expect(requests).toEqual([{ from: "HBAR", to: "USDC", amount: "0.01" }]);
  expect(result.status).toBe("awaiting-human-confirmation");
  expect(JSON.stringify(result)).not.toContain("page-only-secret");
  expect(executions).toEqual([]);
  expect(await session.manual.confirm(undefined)).toBe(false);
  expect(await session.manual.confirm(session.manual.review())).toBe(true);
  expect(executions).toEqual([
    {
      quote: result.quote,
      credentials: { accountId: "0.0.42", privateKey: "page-only-secret" },
    },
  ]);
  expect(executions[0].quote).toBe(result.quote);
  expect(await session.manual.confirm(session.manual.review())).toBe(false);
});

test("new chat quotes and changed settings invalidate previous confirmation", async () => {
  const { session, signing, executions } = setup();
  await session.prepare({ from: "HBAR", to: "USDC", amount: "0.01" });
  const first = session.manual.review();
  await session.prepare({ from: "HBAR", to: "USDC", amount: "0.02" });
  expect(await session.manual.confirm(first)).toBe(false);
  const second = session.manual.review();
  signing.clearKey();
  expect(await session.manual.confirm(second)).toBe(false);
  expect(executions).toEqual([]);
});

test("unsupported chat assets fail without requesting a quote or signing", async () => {
  const { session, requests, executions } = setup();
  await expect(
    session.prepare({ from: "HBAR", to: "DOGE", amount: "0.01" }),
  ).rejects.toThrow("Choose a supported testnet asset.");
  expect(requests).toEqual([]);
  expect(executions).toEqual([]);
});

test("chat can quote without signing credentials and preserves exact-output terms", async () => {
  const { session, signing, requests, executions } = setup();
  signing.clearKey();
  await session.prepare({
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
  expect(session.manual.review()).toBeUndefined();
  expect(executions).toEqual([]);
});

test("quote failures are reported without authorizing an attempt", async () => {
  const { session, executions } = setup({
    quoteSwap: async () => {
      throw new Error("Mirror Node unavailable");
    },
  });
  await expect(
    session.prepare({ from: "HBAR", to: "USD", amount: "0.01" }),
  ).rejects.toThrow("Mirror Node unavailable");
  expect(session.quotes.current()).toEqual({
    status: "error",
    message: "Mirror Node unavailable",
  });
  expect(session.manual.review()).toBeUndefined();
  expect(executions).toEqual([]);
});

test("another chat request cannot replace a quote while its confirmed swap is running", async () => {
  let finish!: () => void;
  const { session, requests } = setup({
    executeQuotedSwap: async () => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return { status: "unknown", transactions: [] };
    },
  });
  await session.prepare({ from: "HBAR", to: "USD", amount: "0.01" });
  const attempt = session.manual.confirm(session.manual.review());
  await expect(
    session.prepare({ from: "HBAR", to: "USD", amount: "0.02" }),
  ).rejects.toThrow("A swap is already running.");
  expect(requests).toHaveLength(1);
  finish();
  await attempt;
  expect(session.manual.current().attempt?.status).toBe("unknown");
});
