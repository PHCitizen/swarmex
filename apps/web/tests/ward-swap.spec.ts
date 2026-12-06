import { expect, test } from "@playwright/test";
import type { SwapQuote, SwapRequest } from "@swarmex/saucerswap";
import {
  createWardSwapHandler,
  createWardSwapSession,
} from "../src/game/council/ward-swap";

function makeFreshQuote(overrides: Partial<SwapQuote> = {}): SwapQuote {
  return {
    from: "HBAR",
    to: "USDC",
    mode: "exact-in",
    amountIn: "4",
    amountOut: "95",
    minAmountOut: "94.5",
    route: ["HBAR", "USDC"],
    expiresAt: "2026-12-06T03:05:00.000Z",
    ...overrides,
  } as SwapQuote;
}

test("Ward swap session delegates one exact-in quote for Tess's exact pair and input amount", async () => {
  const requests: SwapRequest[] = [];
  const cancel = new AbortController();
  const nowMs = Date.parse("2026-12-06T03:00:00.000Z");
  const fresh = makeFreshQuote();
  const session = createWardSwapSession({
    from: "HBAR",
    to: "USDC",
    amount: "4",
    quoteSwap: async (request) => {
      requests.push(request);
      return fresh;
    },
    now: () => nowMs,
    signal: cancel.signal,
  });

  const handler = createWardSwapHandler(session);
  const raw = await handler({ from: "HBAR", to: "USDC", amount: "4" });
  expect(JSON.parse(raw)).toEqual({
    status: "quoted-for-review",
    network: "testnet",
    quote: fresh,
  });
  expect(requests).toEqual([
    { from: "HBAR", to: "USDC", amount: "4", mode: "exact-in" },
  ]);
  expect(session.liveQuote()).toEqual(fresh);

  await expect(
    handler({ from: "HBAR", to: "USDC", amount: "4" }),
  ).rejects.toThrow("already requested");
  expect(requests).toHaveLength(1);
});

test("Ward swap session rejects mismatched pair, altered amount, or term overrides without quoting", async () => {
  const requests: SwapRequest[] = [];
  const cancel = new AbortController();
  const session = createWardSwapSession({
    from: "HBAR",
    to: "USDC",
    amount: "4",
    quoteSwap: async (request) => {
      requests.push(request);
      return makeFreshQuote();
    },
    now: () => Date.parse("2026-12-06T03:00:00.000Z"),
    signal: cancel.signal,
  });

  const handler = createWardSwapHandler(session);
  for (const invalid of [
    { from: "SAUCE", to: "USDC", amount: "4" },
    { from: "USDC", to: "HBAR", amount: "4" },
    { from: "HBAR", to: "SAUCE", amount: "4" },
    { from: "HBAR", to: "USD", amount: "4" },
    { from: "HBAR", to: "USDC", amount: "4.1" },
    { from: "HBAR", to: "USDC", amount: "4", mode: "exact-out" as const },
    { from: "HBAR", to: "USDC", amount: "4", slippageBps: 100 },
  ]) {
    await expect(handler(invalid)).rejects.toThrow();
  }
  expect(requests).toEqual([]);
  expect(session.liveQuote()).toBeUndefined();
});

test("Ward swap session rejects replay after close or abort and discards expired or mismatched quotes", async () => {
  const cancel = new AbortController();
  let nowMs = Date.parse("2026-12-06T03:00:00.000Z");
  const closedSession = createWardSwapSession({
    from: "HBAR",
    to: "USDC",
    amount: "4",
    quoteSwap: async () => makeFreshQuote(),
    now: () => nowMs,
    signal: cancel.signal,
  });
  closedSession.close();
  await expect(
    createWardSwapHandler(closedSession)({
      from: "HBAR",
      to: "USDC",
      amount: "4",
    }),
  ).rejects.toThrow("no longer active");

  const aborted = new AbortController();
  const inFlightSession = createWardSwapSession({
    from: "HBAR",
    to: "USDC",
    amount: "4",
    quoteSwap: async () => {
      aborted.abort();
      return makeFreshQuote();
    },
    now: () => nowMs,
    signal: aborted.signal,
  });
  await expect(
    createWardSwapHandler(inFlightSession)({
      from: "HBAR",
      to: "USDC",
      amount: "4",
    }),
  ).rejects.toThrow();
  expect(inFlightSession.liveQuote()).toBeUndefined();

  const expiredSession = createWardSwapSession({
    from: "HBAR",
    to: "USDC",
    amount: "4",
    quoteSwap: async () =>
      makeFreshQuote({ expiresAt: "2026-12-06T02:59:59.000Z" }),
    now: () => nowMs,
    signal: cancel.signal,
  });
  await expect(
    createWardSwapHandler(expiredSession)({
      from: "HBAR",
      to: "USDC",
      amount: "4",
    }),
  ).rejects.toThrow("expired or mismatched");
  expect(expiredSession.liveQuote()).toBeUndefined();
  expect(expiredSession.failureReason()).toContain("expired or mismatched");

  // Once a quote expires later, liveQuote() no longer returns it.
  const expiringSession = createWardSwapSession({
    from: "HBAR",
    to: "USDC",
    amount: "4",
    quoteSwap: async () =>
      makeFreshQuote({ expiresAt: "2026-12-06T03:01:00.000Z" }),
    now: () => nowMs,
    signal: cancel.signal,
  });
  await createWardSwapHandler(expiringSession)({
    from: "HBAR",
    to: "USDC",
    amount: "4",
  });
  expect(expiringSession.liveQuote()).toBeDefined();
  nowMs = Date.parse("2026-12-06T03:01:00.000Z");
  expect(expiringSession.liveQuote()).toBeUndefined();
});
