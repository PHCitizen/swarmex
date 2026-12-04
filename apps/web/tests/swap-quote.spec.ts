import { expect, test } from "@playwright/test";
import type { SwapQuote } from "@swarmex/saucerswap";
import { SwapQuoteSession } from "../src/debugger/swap-quote-session";

const quote: SwapQuote = {
  from: "HBAR",
  to: "SAUCE",
  mode: "exact-in",
  amountIn: "0.01",
  amountOut: "0.1",
  minAmountOut: "0.0995",
  route: ["HBAR", "SAUCE"],
  expiresAt: "2026-01-01T00:03:00.000Z",
};

test("editing the amount discards a late quote for the old amount", async () => {
  let resolveQuote!: (quote: SwapQuote) => void;
  const pending = new Promise<SwapQuote>((resolve) => {
    resolveQuote = resolve;
  });
  const session = new SwapQuoteSession(() => pending);
  const request = { from: "HBAR", to: "SAUCE", amount: "0.01" } as const;
  const oldQuote = session.getQuote(request);
  expect(session.state).toEqual({ status: "loading" });

  session.invalidate();
  resolveQuote(quote);
  await oldQuote;
  expect(session.state).toEqual({ status: "idle" });
});

test("a displayed quote expires at its deadline and is cleared on edit", async () => {
  const session = new SwapQuoteSession(async () => quote);
  await session.getQuote({ from: "HBAR", to: "SAUCE", amount: "0.01" });
  expect(session.state).toEqual({ status: "quoted", quote });

  session.expire(Date.parse(quote.expiresAt) - 1);
  expect(session.state).toEqual({ status: "quoted", quote });
  session.expire(Date.parse(quote.expiresAt));
  expect(session.state).toEqual({ status: "expired" });
  session.invalidate();
  expect(session.state).toEqual({ status: "idle" });
});
