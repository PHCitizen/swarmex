import { expect, test } from "@playwright/test";
import type {
  SigningCredentials,
  SwapOutcome,
  SwapQuote,
} from "@swarmex/saucerswap";
import { ManualSwapSession } from "../src/debugger/manual-swap-session";
import { SwapQuoteSession } from "../src/debugger/swap-quote-session";
import { SigningSession } from "../src/swap-settings/signing-session";

const quote: SwapQuote = {
  from: "HBAR",
  to: "SAUCE",
  mode: "exact-in",
  amountIn: "0.01",
  amountOut: "0.1",
  minAmountOut: "0.0995",
  route: ["HBAR", "SAUCE"],
  expiresAt: "2030-01-01T00:00:00Z",
};
const now = () => Date.parse("2029-12-31T23:59:00Z");
const confirmed: SwapOutcome = { status: "confirmed", transactions: [] };
const association = {
  step: "associate-output",
  status: "confirmed",
  id: "0.0.42@1.000000000",
  hashscan: "https://hashscan.io/testnet/transaction/0.0.42@1.000000000",
} as const;
const swap = {
  step: "swap",
  id: "0.0.42@2.000000000",
  hashscan: "https://hashscan.io/testnet/transaction/0.0.42@2.000000000",
} as const;

test("settings credentials are shared with swap review and changes invalidate approval", async () => {
  const signing = new SigningSession();
  const signers: SigningCredentials[] = [];
  const session = new ManualSwapSession(
    () => quote,
    async (_, signer) => {
      signers.push(signer);
      return confirmed;
    },
    now,
    signing,
  );
  const observed: boolean[] = [];
  const unsubscribe = session.subscribe(() => {
    observed.push(session.current().hasKey);
  });
  expect(session.canReview(quote)).toBe(false);
  signing.update(" 0.0.42 ", " page-only-key ");
  const first = session.review();
  expect(first?.accountId).toBe("0.0.42");
  expect(JSON.stringify(signing.current())).not.toContain("page-only-key");
  signing.update("0.0.43");
  expect(await session.confirm(first)).toBe(false);
  expect(await session.confirm(session.review())).toBe(true);
  expect(signers).toEqual([
    { accountId: "0.0.43", privateKey: "page-only-key" },
  ]);
  signing.clearKey();
  expect(session.current().hasKey).toBe(false);
  expect(observed.at(-1)).toBe(false);
  unsubscribe();
});

test("changing accounts requires fresh confirmation, not a fresh quote", async () => {
  const signers: SigningCredentials[] = [];
  const session = new ManualSwapSession(
    () => quote,
    async (original, signer) => {
      expect(original).toBe(quote);
      signers.push(signer);
      return confirmed;
    },
    now,
  );
  session.setAccount("0.0.42");
  session.setKey("page-only-key");
  const first = session.review();
  expect(first).toMatchObject({
    accountId: "0.0.42",
    quote: { minAmountOut: "0.0995" },
  });
  expect(JSON.stringify(session.current())).not.toContain("page-only-key");
  session.setAccount("0.0.43");
  expect(await session.confirm(first)).toBe(false);
  expect(signers).toEqual([]);
  const updated = session.review();
  expect(updated?.accountId).toBe("0.0.43");
  expect(updated?.quote).toBe(quote);
  expect(await session.confirm(updated)).toBe(true);
  expect(signers).toEqual([
    { accountId: "0.0.43", privateKey: "page-only-key" },
  ]);
});

test("changing quote mode requires a fresh quote and confirmation of the maximum spend", async () => {
  const exactOutput: SwapQuote = {
    from: "HBAR",
    to: "SAUCE",
    mode: "exact-out",
    amountIn: "0.001",
    amountOut: "0.01",
    maxAmountIn: "0.001005",
    route: ["HBAR", "SAUCE"],
    expiresAt: quote.expiresAt,
  };
  const quotes = new SwapQuoteSession(async ({ mode }) =>
    mode === "exact-out" ? exactOutput : quote,
  );
  const executed: SwapQuote[] = [];
  const manual = new ManualSwapSession(
    () => {
      const state = quotes.current();
      return state.status === "quoted" ? state.quote : undefined;
    },
    async (original) => {
      executed.push(original);
      return confirmed;
    },
    now,
  );
  manual.setAccount("0.0.42");
  manual.setKey("page-only-key");
  const terms = { from: "HBAR", to: "SAUCE", amount: "0.01" } as const;
  await quotes.getQuote({ ...terms, mode: "exact-in" });
  const old = manual.review();
  expect(old?.quote).toBe(quote);

  quotes.invalidate();
  expect(manual.review()).toBeUndefined();
  await quotes.getQuote({ ...terms, mode: "exact-out" });
  expect(await manual.confirm(old)).toBe(false);
  const next = manual.review();
  expect(next).toMatchObject({
    accountId: "0.0.42",
    quote: { mode: "exact-out", maxAmountIn: "0.001005" },
  });
  expect(await manual.confirm(next)).toBe(true);
  expect(executed).toHaveLength(1);
  expect(executed[0]).toBe(exactOutput);
});

test("a confirmed attempt keeps its credentials even after clearing the key and editing the account", async () => {
  let release!: () => void;
  const paused = new Promise<void>((resolve) => {
    release = resolve;
  });
  let current = quote;
  const observed: SigningCredentials[] = [];
  const session = new ManualSwapSession(
    () => current,
    async (_, signer, options) => {
      options?.onTransaction?.(association);
      await paused;
      expect(options?.signal?.aborted).toBe(false);
      observed.push(signer);
      return {
        status: "confirmed",
        transactions: [association, { ...swap, status: "confirmed" }],
      };
    },
    now,
  );
  session.setAccount("0.0.42");
  session.setKey("first-key");
  const confirmation = session.review();
  const running = session.confirm(confirmation);
  expect(session.current().attempt).toEqual({
    status: "running",
    transactions: [association],
  });
  expect(await session.confirm(confirmation)).toBe(false);
  session.setKey("");
  session.setAccount("0.0.43");
  current = { ...quote, amountIn: "0.02" };
  expect(session.review()).toBeUndefined();
  release();
  await running;
  expect(observed).toEqual([{ accountId: "0.0.42", privateKey: "first-key" }]);
  expect(session.current().attempt).toMatchObject({ status: "confirmed" });
  expect(session.review()).toBeUndefined();
});

test("the key is reusable until page exit, and an old review cannot sign changed terms", async () => {
  let current = quote;
  const signers: SigningCredentials[] = [];
  const session = new ManualSwapSession(
    () => current,
    async (_, signer) => {
      signers.push(signer);
      return confirmed;
    },
    now,
  );
  session.setAccount("0.0.42");
  session.setKey("reusable-key");
  const stale = session.review();
  current = { ...quote, amountIn: "0.02" };
  expect(await session.confirm(stale)).toBe(false);
  expect(await session.confirm(session.review())).toBe(true);
  expect(session.review()).toBeUndefined();
  current = { ...quote, amountIn: "0.03" };
  expect(await session.confirm(session.review())).toBe(true);
  const newPage = new ManualSwapSession(
    () => current,
    async () => confirmed,
    now,
  );
  newPage.setAccount("0.0.42");
  expect(newPage.review()).toBeUndefined();
  session.leavePage();
  expect(session.current().hasKey).toBe(false);
  expect(signers.map(({ privateKey }) => privateKey)).toEqual([
    "reusable-key",
    "reusable-key",
  ]);
});

test("page exit clears the key, signals stop, and keeps known transaction IDs if the result is uncertain", async () => {
  let finish!: (result: SwapOutcome) => void;
  const pending = new Promise<SwapOutcome>((resolve) => {
    finish = resolve;
  });
  let signal: AbortSignal | undefined;
  const session = new ManualSwapSession(
    () => quote,
    async (_, __, options) => {
      signal = options?.signal;
      options?.onTransaction?.(association);
      options?.onTransaction?.({ ...swap, status: "submitting" });
      return pending;
    },
    now,
  );
  session.setAccount("0.0.42");
  session.setKey("page-only-key");
  const running = session.confirm(session.review());
  session.leavePage();
  expect(signal?.aborted).toBe(true);
  expect(session.current().hasKey).toBe(false);
  const unknown: SwapOutcome = {
    status: "unknown",
    transactions: [association, { ...swap, status: "unknown" }],
  };
  finish(unknown);
  await running;
  expect(session.current().attempt).toEqual(unknown);
  expect(session.review()).toBeUndefined();
});
