import { expect, test } from "@playwright/test";
import {
  analystSchema,
  councilRules,
  managerSchema,
  parseOutput,
  type Stage,
} from "../src/agents/council/contracts";
import { AiCouncil } from "../src/agents/council/council";
import {
  createCouncilJournal,
  type JournalEntry,
} from "../src/agents/council/journal";
import { PaperExecutor } from "../src/agents/council/paper-executor";
import {
  type CouncilContext,
  evaluateRisk,
  type RiskInput,
} from "../src/agents/council/risk";
import type {
  ChatCompletion,
  ChatMessage,
} from "../src/game/completion/chat-completion";
import { SyntheticEventFeed } from "../src/game/events/event-feed";

const now = Date.parse("2026-12-05T12:00:00Z");
const signal = {
  signalId: "news:1",
  headlines: "Supplied company release",
  receivedAt: now,
};
const scout = {
  pass: true,
  tickers: ["ETH"],
  event_type: "company-release",
  published_at: new Date(now).toISOString(),
  novelty_0to10: 8,
  reason: "Material supplied event.",
};
const analyst = {
  direction: "LONG" as const,
  thesis: "Worked example.",
  priced_in_pct: 20,
  horizon: "24h",
  invalidation_condition: "Claim withdrawn.",
  confidence_0to1: 0.7,
};
const skeptic = {
  verdict: "NO_OBJECTION" as const,
  strongest_counterargument: "May already be priced in.",
};
const proposal = {
  action: "BUY" as const,
  ticker: "ETH",
  entry_limit: 100,
  stop_loss: 90,
  take_profit: 120,
  max_hold: "1d",
  rationale: "Worked example.",
};
const quote = {
  ticker: "ETH",
  bid: 99.9,
  ask: 100,
  observedAt: now,
  quantityStep: 0.01,
};

function context(): CouncilContext {
  return {
    watchlist: ["ETH"],
    newsStatus: "CONFIRMED",
    publishedAt: now,
    market: {
      priceAction: [98, 99, 100],
      volume: 1_000_000,
      fundamentals: "Supplied example only.",
    },
    quotes: [quote],
    account: {
      observedAt: now,
      equity: 10_000,
      dayStartEquity: 10_000,
      positions: [],
      pending: [],
      apiHealthy: true,
      positionsMatch: true,
    },
  };
}

function riskInput(): RiskInput {
  return {
    ...signal,
    now,
    halted: false,
    duplicate: false,
    context: context(),
    scout,
    analyst,
    skeptic,
    proposal,
  };
}

function accountWith(
  patch: Partial<NonNullable<CouncilContext["account"]>>,
): CouncilContext {
  const base = context();
  if (!base.account) throw new Error("Worked example requires an account.");
  return { ...base, account: { ...base.account, ...patch } };
}

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

function setup(
  options: {
    outputs?: unknown[];
    readContext?: () => Promise<CouncilContext>;
    storage?: ReturnType<typeof memoryStorage>;
  } = {},
) {
  const calls: { messages: readonly ChatMessage[]; sessionId: string }[] = [];
  const outputs = [...(options.outputs ?? [scout, analyst, skeptic, proposal])];
  const completion: ChatCompletion = {
    async createChatCompletion(messages, { sessionId }) {
      calls.push({ messages, sessionId });
      const output = outputs.shift();
      if (output instanceof Error) throw output;
      return typeof output === "string" ? output : JSON.stringify(output);
    },
  };
  const journal = createCouncilJournal(options.storage ?? memoryStorage());
  const council = new AiCouncil({
    completion,
    journal,
    now: () => now,
    readContext: options.readContext ?? (async () => context()),
  });
  return { calls, journal, council };
}

test("code sizes $50 risk at a $10 stop distance as five units, regardless of confidence", () => {
  for (const confidence_0to1 of [0.01, 0.99]) {
    const decision = evaluateRisk({
      ...riskInput(),
      analyst: { ...analyst, confidence_0to1 },
    });
    expect(decision).toMatchObject({
      allowed: true,
      order: { quantity: 5, limit: 100, type: "LIMIT", maxHoldMs: 86_400_000 },
    });
  }
});

test("10% ticker exposure caps a tight-stop trade at ten units", () => {
  expect(
    evaluateRisk({
      ...riskInput(),
      proposal: { ...proposal, stop_loss: 99 },
    }),
  ).toMatchObject({ allowed: true, order: { quantity: 10 } });
});

test("50% total exposure includes pending orders and leaves only $200 capacity", () => {
  expect(
    evaluateRisk({
      ...riskInput(),
      context: accountWith({
        positions: [{ ticker: "BTC", quantity: 40, mark: 100 }],
        pending: [{ ticker: "HBAR", notional: 800 }],
      }),
    }),
  ).toMatchObject({ allowed: true, order: { quantity: 2 } });
});

const rejectedCases: {
  name: string;
  change: (input: RiskInput) => RiskInput;
  reason: string;
}[] = [
  {
    name: "unconfirmed news",
    change: (i) => ({
      ...i,
      context: { ...i.context, newsStatus: "UNCONFIRMED" },
    }),
    reason: "not confirmed",
  },
  {
    name: "false news",
    change: (i) => ({ ...i, context: { ...i.context, newsStatus: "FALSE" } }),
    reason: "not confirmed",
  },
  {
    name: "Skeptic BLOCK",
    change: (i) => ({ ...i, skeptic: { ...skeptic, verdict: "BLOCK" } }),
    reason: "Skeptic",
  },
  {
    name: "Analyst NO_TRADE",
    change: (i) => ({ ...i, analyst: { ...analyst, direction: "NO_TRADE" } }),
    reason: "Analyst",
  },
  {
    name: "manual halt",
    change: (i) => ({ ...i, halted: true }),
    reason: "kill switch",
  },
  {
    name: "duplicates",
    change: (i) => ({ ...i, duplicate: true }),
    reason: "Duplicate",
  },
  {
    name: "outside watchlist",
    change: (i) => ({ ...i, proposal: { ...proposal, ticker: "BTC" } }),
    reason: "watchlist",
  },
  {
    name: "old signal",
    change: (i) => ({ ...i, receivedAt: now - 3_600_001 }),
    reason: "stale",
  },
  {
    name: "future publication",
    change: (i) => ({ ...i, context: { ...i.context, publishedAt: now + 1 } }),
    reason: "stale",
  },
  {
    name: "missing publication",
    change: (i) => ({ ...i, context: { ...i.context, publishedAt: null } }),
    reason: "missing",
  },
  {
    name: "missing account",
    change: (i) => ({ ...i, context: { ...i.context, account: null } }),
    reason: "snapshot",
  },
  {
    name: "stale account",
    change: (i) => ({
      ...i,
      context: accountWith({ observedAt: now - 60_001 }),
    }),
    reason: "stale",
  },
  {
    name: "2% daily loss boundary",
    change: (i) => ({ ...i, context: accountWith({ equity: 9_800 }) }),
    reason: "Daily loss",
  },
  {
    name: "API errors",
    change: (i) => ({ ...i, context: accountWith({ apiHealthy: false }) }),
    reason: "API error",
  },
  {
    name: "position mismatches",
    change: (i) => ({ ...i, context: accountWith({ positionsMatch: false }) }),
    reason: "mismatch",
  },
  {
    name: "missing quotes",
    change: (i) => ({ ...i, context: { ...i.context, quotes: [] } }),
    reason: "quote",
  },
  {
    name: "wide spreads",
    change: (i) => ({
      ...i,
      context: { ...i.context, quotes: [{ ...quote, bid: 90 }] },
    }),
    reason: "Spread",
  },
  {
    name: "stale quotes",
    change: (i) => ({
      ...i,
      context: {
        ...i.context,
        quotes: [{ ...quote, observedAt: now - 60_001 }],
      },
    }),
    reason: "quote",
  },
  {
    name: "invalid stops",
    change: (i) => ({ ...i, proposal: { ...proposal, stop_loss: 101 } }),
    reason: "stop-loss",
  },
  {
    name: "missing limit",
    change: (i) => ({ ...i, proposal: { ...proposal, entry_limit: null } }),
    reason: "limit",
  },
  {
    name: "excessive holding time",
    change: (i) => ({ ...i, proposal: { ...proposal, max_hold: "8d" } }),
    reason: "Holding period",
  },
  {
    name: "conflicting direction",
    change: (i) => ({ ...i, analyst: { ...analyst, direction: "SHORT" } }),
    reason: "contradicts",
  },
  {
    name: "same-ticker pending order",
    change: (i) => ({
      ...i,
      context: accountWith({ pending: [{ ticker: "ETH", notional: 10 }] }),
    }),
    reason: "already pending",
  },
  {
    name: "unpriced holdings",
    change: (i) => ({
      ...i,
      context: accountWith({
        positions: [{ ticker: "BTC", quantity: 1, mark: NaN }],
      }),
    }),
    reason: "Invalid positions",
  },
];

for (const { name, change, reason } of rejectedCases)
  test(`risk code rejects ${name}`, () => {
    expect(evaluateRisk(change(riskInput()))).toMatchObject({
      allowed: false,
      reason: expect.stringContaining(reason),
    });
  });

test("short sizing uses stop above entry and target below entry", () => {
  expect(
    evaluateRisk({
      ...riskInput(),
      analyst: { ...analyst, direction: "SHORT" },
      proposal: {
        ...proposal,
        action: "SHORT",
        stop_loss: 110,
        take_profit: 80,
      },
    }),
  ).toMatchObject({ allowed: true, order: { action: "SHORT", quantity: 5 } });
});

test("SELL and COVER close only the available matching position", () => {
  for (const [action, quantity] of [
    ["SELL", 3],
    ["COVER", -3],
  ] as const) {
    expect(
      evaluateRisk({
        ...riskInput(),
        context: accountWith({
          positions: [{ ticker: "ETH", quantity, mark: 100 }],
        }),
        proposal: { ...proposal, action, stop_loss: null, take_profit: null },
      }),
    ).toMatchObject({ allowed: true, order: { action, quantity: 3 } });
    expect(
      evaluateRisk({ ...riskInput(), proposal: { ...proposal, action } })
        .allowed,
    ).toBe(false);
  }
});

test("strict JSON rejects extra commands, markdown fences, invalid enums and out-of-range confidence", () => {
  for (const raw of [
    JSON.stringify({ ...proposal, execute: true }),
    `\`\`\`json\n${JSON.stringify(proposal)}\n\`\`\``,
    JSON.stringify({ ...proposal, action: "MARKET_BUY" }),
  ])
    expect(() => parseOutput(managerSchema, raw)).toThrow();
  expect(() =>
    parseOutput(
      analystSchema,
      JSON.stringify({ ...analyst, confidence_0to1: 1.1 }),
    ),
  ).toThrow();
});

test("pipeline runs the four requested roles with isolated tool-free sessions and durable records", async () => {
  const { council, calls, journal } = setup();
  await council.consider(signal);
  expect(council.current().action).toBe("PAPER_ORDER");
  expect(calls.map((call) => call.sessionId.split(":")[1])).toEqual([
    "scout",
    "analyst",
    "skeptic",
    "portfolio-manager",
  ]);
  expect(new Set(calls.map((call) => call.sessionId)).size).toBe(4);
  for (const call of calls)
    expect(call.messages[0].content).toContain(councilRules);
  expect(
    journal.entries().filter((entry) => entry.kind === "output"),
  ).toHaveLength(4);
  expect(
    journal.entries().filter((entry) => entry.kind === "order"),
  ).toHaveLength(1);
  expect(
    journal.entries().filter((entry) => entry.kind === "fill"),
  ).toHaveLength(0);
  expect(calls[3].messages[1].content).toContain("strongest_counterargument");
  council.close();
});

test("a rejected Scout stops the pipeline and creates no order", async () => {
  const { council, calls, journal } = setup({
    outputs: [{ ...scout, pass: false, reason: "Missing publication time." }],
  });
  await council.consider(signal);
  expect(calls).toHaveLength(1);
  expect(council.current()).toMatchObject({
    action: "NO_TRADE",
    halted: false,
  });
  expect(journal.entries().some((entry) => entry.kind === "order")).toBe(false);
});

test("Mira's existing rejected batches are journaled before the structured council starts", async () => {
  const raw = JSON.stringify({
    summary: "Routine recap.",
    qualifyingHeadlines: [],
  });
  const { council, calls, journal } = setup({ outputs: [raw] });
  const result = await council.newsCompletion.createChatCompletion(
    [{ role: "user", content: "Supplied recap only." }],
    { sessionId: "news-reader:batch-1" },
  );
  expect(result).toBe(raw);
  expect(calls).toHaveLength(1);
  expect(journal.entries().map((entry) => entry.kind)).toEqual([
    "request",
    "output",
  ]);
  expect(journal.entries()[0].data).toMatchObject({ stage: "mira-prefilter" });
});

test("two different signals cannot create overlapping paper orders for the same ticker", async () => {
  const { council, journal } = setup({
    outputs: [
      scout,
      analyst,
      skeptic,
      proposal,
      scout,
      analyst,
      skeptic,
      proposal,
    ],
  });
  await Promise.all([
    council.consider(signal),
    council.consider({ ...signal, signalId: "news:2" }),
  ]);
  expect(
    journal.entries().filter((entry) => entry.kind === "order"),
  ).toHaveLength(1);
  expect(council.current()).toMatchObject({
    action: "NO_TRADE",
    reason: "An order is already pending for this ticker.",
  });
});

test("unreconciled paper orders halt on reload rather than being replayed", async () => {
  const storage = memoryStorage();
  const first = setup({ storage });
  await first.council.consider(signal);
  first.council.close();
  const second = setup({ storage });
  await second.council.consider({ ...signal, signalId: "news:2" });
  expect(second.calls).toHaveLength(0);
  expect(second.council.current().halted).toBe(true);
  expect(
    second.journal.entries().filter((entry) => entry.kind === "order"),
  ).toHaveLength(1);
});

test("a daily-loss halt cannot be cleared by a later recovered-equity snapshot", async () => {
  let reads = 0;
  const { council, calls } = setup({
    readContext: async () =>
      ++reads === 1 ? accountWith({ equity: 9_800 }) : context(),
  });
  await council.consider(signal);
  await council.consider({ ...signal, signalId: "news:2" });
  expect(reads).toBe(1);
  expect(calls).toHaveLength(0);
  expect(council.current()).toMatchObject({ halted: true, action: "NO_TRADE" });
});

test("the manager cannot override BLOCK even when it emits BUY", async () => {
  const { council, journal } = setup({
    outputs: [scout, analyst, { ...skeptic, verdict: "BLOCK" }, proposal],
  });
  await council.consider(signal);
  expect(council.current()).toMatchObject({
    action: "NO_TRADE",
    reason: "Skeptic blocked the trade.",
  });
  expect(journal.entries().some((entry) => entry.kind === "order")).toBe(false);
});

test("skipping the Verifier never implicitly confirms news", async () => {
  const { council } = setup({
    readContext: async () => ({ ...context(), newsStatus: "UNCONFIRMED" }),
  });
  await council.consider(signal);
  expect(council.current()).toMatchObject({
    action: "NO_TRADE",
    reason: "News is not confirmed.",
  });
});

test("execution refresh catches a position mismatch after the model calls", async () => {
  let reads = 0;
  const { council, journal } = setup({
    readContext: async () =>
      ++reads === 1 ? context() : accountWith({ positionsMatch: false }),
  });
  await council.consider(signal);
  expect(council.current().halted).toBe(true);
  expect(journal.entries().some((entry) => entry.kind === "order")).toBe(false);
});

test("bad JSON and provider errors halt without logging exception secrets", async () => {
  for (const output of ["not JSON", new Error("secret-broker-key")]) {
    const { council, journal } = setup({ outputs: [output] });
    await council.consider(signal);
    expect(council.current()).toMatchObject({
      halted: true,
      action: "NO_TRADE",
    });
    expect(JSON.stringify(journal.entries())).not.toContain(
      "secret-broker-key",
    );
    expect(journal.entries().some((entry) => entry.kind === "order")).toBe(
      false,
    );
  }
});

test("duplicate news remains rejected after recreating the council", async () => {
  const storage = memoryStorage();
  const first = setup({ storage, outputs: [{ ...scout, pass: false }] });
  await first.council.consider(signal);
  first.council.close();
  const second = setup({ storage });
  await second.council.consider(signal);
  expect(second.calls).toHaveLength(0);
  expect(second.council.current().reason).toContain("Duplicate");
});

test("manual kill switch persists across council recreation", async () => {
  const storage = memoryStorage();
  const first = setup({ storage });
  first.council.halt();
  const second = setup({ storage });
  await second.council.consider(signal);
  expect(second.calls).toHaveLength(0);
  expect(second.council.current().halted).toBe(true);
});

test("halting during a model call prevents every later stage and order", async () => {
  let resolve!: (raw: string) => void;
  const journal = createCouncilJournal(memoryStorage());
  const council = new AiCouncil({
    journal,
    now: () => now,
    readContext: async () => context(),
    completion: {
      createChatCompletion: () =>
        new Promise((done) => {
          resolve = done;
        }),
    },
  });
  const pending = council.consider(signal);
  await expect.poll(() => typeof resolve).toBe("function");
  council.halt();
  resolve(JSON.stringify(scout));
  await pending;
  expect(council.current().halted).toBe(true);
  expect(journal.entries().some((entry) => entry.kind === "order")).toBe(false);
});

test("journal failure means no model call and no order", async () => {
  const storage = memoryStorage();
  storage.setItem = () => {
    throw new Error("Quota exceeded");
  };
  const { council, calls } = setup({ storage });
  await council.consider(signal);
  expect(calls).toHaveLength(0);
  expect(council.canReviewNews()).toBe(false);
  expect(council.current()).toMatchObject({ halted: true, action: "NO_TRADE" });
});

test("a second journal writer cannot silently overwrite the first writer's entries", () => {
  const storage = memoryStorage();
  const first = createCouncilJournal(storage);
  const second = createCouncilJournal(storage);
  const entry: JournalEntry = {
    at: now,
    signalId: "first",
    kind: "input",
    data: {},
  };
  first.append(entry);
  expect(() => second.append({ ...entry, signalId: "second" })).toThrow(
    "another session",
  );
  expect(createCouncilJournal(storage).entries()).toEqual([entry]);
});

test("paper orders wait for a crossing quote, fill once, and cannot be resubmitted", () => {
  const decision = evaluateRisk(riskInput());
  if (!decision.allowed) throw new Error("Expected an allowed worked example.");
  const executor = new PaperExecutor();
  executor.submit(decision.order);
  expect(executor.match({ ...quote, ask: 101 }, now)).toEqual([]);
  expect(executor.match({ ...quote, observedAt: now - 1 }, now)).toEqual([]);
  expect(executor.match(quote, now)).toEqual([
    {
      orderId: decision.order.id,
      signalId: signal.signalId,
      ticker: "ETH",
      quantity: 5,
      price: 100,
      at: now,
      mode: "paper",
    },
  ]);
  expect(executor.match(quote, now)).toEqual([]);
  expect(() => executor.submit(decision.order)).toThrow("Duplicate");
});

test("a paper fill is journaled and further trading waits for reconciliation", async () => {
  const { council, journal } = setup();
  await council.consider(signal);
  council.matchPaperQuote(quote);
  expect(
    journal.entries().filter((entry) => entry.kind === "fill"),
  ).toHaveLength(1);
  expect(council.current().halted).toBe(true);
});

test("the existing council:start event starts the pipeline and disconnect stops future work", async () => {
  const { council, calls } = setup({ outputs: [{ ...scout, pass: false }] });
  const feed = new SyntheticEventFeed();
  const stop = council.connect(feed);
  feed.start();
  feed.dispatchEvent({ type: "council:start", headlines: signal.headlines });
  await expect.poll(() => calls.length).toBe(1);
  stop();
  feed.stop();
  feed.dispatchEvent({ type: "council:start", headlines: "Another headline" });
  await council.consider({ ...signal, signalId: "after-close" });
  expect(calls).toHaveLength(1);
});

test("per-role completion adapters allow a stronger Analyst without granting tools", async () => {
  const roles: Stage[] = [];
  const outputs = { scout, analyst, skeptic, "portfolio-manager": proposal };
  const completions = Object.fromEntries(
    (Object.keys(outputs) as Stage[]).map((stage) => [
      stage,
      {
        createChatCompletion: async () => {
          roles.push(stage);
          return JSON.stringify(outputs[stage]);
        },
      },
    ]),
  );
  const council = new AiCouncil({
    completion: {
      createChatCompletion: async () => {
        throw new Error("Unexpected default model");
      },
    },
    completions,
    journal: createCouncilJournal(memoryStorage()),
    readContext: async () => context(),
    now: () => now,
  });
  await council.consider(signal);
  expect(roles).toEqual(["scout", "analyst", "skeptic", "portfolio-manager"]);
  expect(council.current().action).toBe("PAPER_ORDER");
});
