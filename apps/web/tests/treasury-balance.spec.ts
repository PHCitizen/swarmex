import { expect, test } from "@playwright/test";
import { readPortfolio, valuePortfolio } from "../src/treasury/portfolio";
import { PortfolioSession } from "../src/treasury/portfolio-session";

const prices = [
  { id: "0.0.15058", decimals: 8, priceUsd: 0.1 },
  { id: "0.0.10", decimals: 6, priceUsd: 1 },
  { id: "0.0.11", decimals: 2, priceUsd: 2 },
];

test("HBAR plus all priced tokens worth $120 gives one diamond and two gold bars", () => {
  // 100 HBAR × $0.10 + 100 tokens × $1 + 5 tokens × $2 = $120.
  expect(
    valuePortfolio(
      "10000000000",
      [
        { token_id: "0.0.10", balance: "100000000" },
        { token_id: "0.0.11", balance: "500" },
      ],
      prices,
    ),
  ).toEqual({ usd: 120, diamonds: 1n, goldBars: 2n, unpriced: [] });
});

test("denominations floor the combined value without rounding up", () => {
  for (const [usd, diamonds, goldBars] of [
    [0, 0n, 0n],
    [9.99, 0n, 0n],
    [10, 0n, 1n],
    [99.99, 0n, 9n],
    [100, 1n, 0n],
    [129.99, 1n, 2n],
    [1230, 12n, 3n],
  ] as const) {
    expect(
      valuePortfolio(
        0,
        [{ token_id: "0.0.10", balance: Math.round(usd * 1e6) }],
        prices,
      ),
    ).toMatchObject({ usd, diamonds, goldBars });
  }
  expect(
    valuePortfolio(
      5_000_000_000,
      [{ token_id: "0.0.10", balance: 5_000_000 }],
      prices,
    ).goldBars,
  ).toBe(1n);
});

test("unknown and zero-priced holdings are explicit, not silently valued at zero", () => {
  expect(
    valuePortfolio(
      0,
      [
        { token_id: "0.0.99", balance: 10 },
        { token_id: "0.0.98", balance: 1 },
        { token_id: "0.0.97", balance: 0 },
      ],
      [...prices, { id: "0.0.98", decimals: 0, priceUsd: 0 }],
    ),
  ).toEqual({
    usd: 0,
    diamonds: 0n,
    goldBars: 0n,
    unpriced: ["0.0.99", "0.0.98"],
  });
  expect(() => valuePortfolio(Number.MAX_SAFE_INTEGER + 1, [], prices)).toThrow(
    "precision",
  );
});

test("decimal USD prices do not lose a full bar at a floating-point boundary", () => {
  expect(
    valuePortfolio(
      0,
      [{ token_id: "0.0.10", balance: 1_000_000_000 }],
      [{ id: "0.0.10", decimals: 6, priceUsd: 0.29 }],
    ),
  ).toMatchObject({ usd: 290, diamonds: 2n, goldBars: 9n });
});

test("public account lookup includes every token page and uses token IDs", async () => {
  const urls: string[] = [];
  const request: typeof fetch = async (input, init) => {
    const url = String(input);
    urls.push(url);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.headers).toBeUndefined();
    if (url.includes("saucerswap")) return Response.json(prices);
    if (url.endsWith("/accounts/0.0.42")) {
      return Response.json({ balance: { balance: 10_000_000_000 } });
    }
    if (url.endsWith("?limit=100")) {
      return Response.json({
        tokens: [{ token_id: "0.0.10", balance: 100_000_000 }],
        links: { next: "/api/v1/accounts/0.0.42/tokens?token.id=gt:0.0.10" },
      });
    }
    return Response.json({
      tokens: [{ token_id: "0.0.11", balance: 500 }],
      links: { next: null },
    });
  };
  expect(
    await readPortfolio("0.0.42", new AbortController().signal, request),
  ).toMatchObject({ usd: 120, diamonds: 1n, goldBars: 2n });
  expect(urls).toHaveLength(4);
});

test("invalid accounts, HTTP failures and external pagination fail explicitly", async () => {
  const signal = new AbortController().signal;
  await expect(readPortfolio("../secret", signal)).rejects.toThrow(
    "account ID",
  );
  await expect(
    readPortfolio(
      "0.0.42",
      signal,
      async () => new Response("", { status: 503 }),
    ),
  ).rejects.toThrow("503");
  await expect(
    readPortfolio("0.0.42", signal, async (input) => {
      if (String(input).includes("saucerswap")) return Response.json(prices);
      if (String(input).includes("?")) {
        return Response.json({
          tokens: [],
          links: { next: "https://example.com/leak" },
        });
      }
      return Response.json({ balance: { balance: 0 } });
    }),
  ).rejects.toThrow("pagination");
});

test("switching accounts clears inventory and ignores late replies", async () => {
  let resolveOld!: (value: ReturnType<typeof valuePortfolio>) => void;
  const session = new PortfolioSession(async (account) => {
    if (account === "0.0.1") {
      return new Promise((resolve) => {
        resolveOld = resolve;
      });
    }
    return valuePortfolio(0, [], prices);
  });
  const old = session.load("0.0.1");
  expect(session.current()).toEqual({ accountId: "0.0.1", status: "loading" });
  await session.load("0.0.2");
  resolveOld(valuePortfolio(100_000_000_000, [], prices));
  await old;
  expect(session.current()).toMatchObject({
    accountId: "0.0.2",
    status: "ready",
    portfolio: { usd: 0 },
  });
  await session.load("");
  expect(session.current()).toEqual({ accountId: "", status: "empty" });
});

test("refresh failure clears the old valuation and disposal suppresses pending replies", async () => {
  let fail = false;
  const session = new PortfolioSession(async () => {
    if (fail) throw new Error("Offline");
    return valuePortfolio(10_000_000_000, [], prices);
  });
  await session.load("0.0.42");
  expect(session.current().portfolio?.goldBars).toBe(1n);
  fail = true;
  await session.load("0.0.42");
  expect(session.current()).toEqual({
    accountId: "0.0.42",
    status: "error",
    error: "Offline",
  });
  const pending = session.load("0.0.43");
  session.cancel();
  await pending;
  expect(session.current().status).toBe("loading");
});
