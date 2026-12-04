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
  expect(session.current()).toEqual({ status: "loading" });

  session.invalidate();
  resolveQuote(quote);
  await oldQuote;
  expect(session.current()).toEqual({ status: "idle" });
});

test("a late error does not hide the quote for edited terms", async () => {
  let rejectQuote!: (error: Error) => void;
  const pending = new Promise<SwapQuote>((_, reject) => {
    rejectQuote = reject;
  });
  const newQuote = {
    ...quote,
    amountIn: "0.02",
    amountOut: "0.2",
    minAmountOut: "0.199",
  };
  const session = new SwapQuoteSession(({ amount }) =>
    amount === "0.01" ? pending : Promise.resolve(newQuote),
  );
  const request = { from: "HBAR", to: "SAUCE", amount: "0.01" } as const;
  const oldQuote = session.getQuote(request);
  session.invalidate();
  await session.getQuote({ ...request, amount: "0.02" });
  rejectQuote(new Error("Network timeout"));
  await oldQuote;

  expect(session.current()).toEqual({ status: "quoted", quote: newQuote });
});

test("a displayed quote expires at its deadline and is cleared on edit", async () => {
  const session = new SwapQuoteSession(async () => quote);
  await session.getQuote({ from: "HBAR", to: "SAUCE", amount: "0.01" });
  expect(session.current()).toEqual({ status: "quoted", quote });

  expect(session.refreshExpiry(Date.parse(quote.expiresAt) - 1)).toBe(1);
  expect(session.current()).toEqual({ status: "quoted", quote });
  expect(session.refreshExpiry(Date.parse(quote.expiresAt))).toBeUndefined();
  expect(session.current()).toEqual({ status: "expired" });
  session.invalidate();
  expect(session.current()).toEqual({ status: "idle" });
});
