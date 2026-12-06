import { expect, test } from "@playwright/test";
import type { CouncilMarket } from "@swarmex/market-data/council";
import type {
  CouncilJournal,
  JournalEntry,
} from "../src/agents/council/journal";
import { readCouncilMarket } from "../src/agents/council/market";
import { PaperBroker } from "../src/agents/council/paper-broker";
import { CouncilPreferencesStore } from "../src/agents/council/preferences";
import type { PaperOrder, Quote } from "../src/agents/council/risk";
import { createPaperCouncilSession } from "../src/agents/council/session";
import { PaperStudy } from "../src/agents/council/study";
import type { ChatCompletionOptions } from "../src/game/completion/chat-completion";
import { EventChatCompletion } from "../src/game/completion/event-chat-completion";
import { SyntheticEventFeed } from "../src/game/events/event-feed";

const at = Date.parse("2026-12-05T12:00:00Z");
const quote: Quote = {
  ticker: "ETH",
  bid: 99.9,
  ask: 100,
  quantityStep: 0.01,
  observedAt: at,
};
const order: PaperOrder = {
  id: "entry",
  signalId: "news:1",
  type: "LIMIT",
  action: "BUY",
  ticker: "ETH",
  quantity: 5,
  limit: 101,
  stopLoss: 90,
  takeProfit: 120,
  maxHoldMs: 86_400_000,
  createdAt: at,
};
function journal(): CouncilJournal {
  const entries: JournalEntry[] = [];
  return {
    append: (entry) => {
      entries.push(structuredClone(entry));
    },
    entries: () => structuredClone(entries),
  };
}
function preferences() {
  const data = new Map<string, string>();
  return new CouncilPreferencesStore({
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  });
}
function market(time = at, bid = 99.9, ask = 100): CouncilMarket {
  return {
    observedAt: time,
    assets: ["BTC", "ETH", "HBAR"].map((ticker) => ({
      ticker,
      bid,
      ask,
      observedAt: time,
      quantityStep: 0.01,
      volume24h: 1_000_000,
      open24h: 98,
      price: 100,
      closes: [{ at: time - 3_600_000, price: 98 }],
      fundamentals: {
        marketCapUsd: 10_000_000,
        circulatingSupply: 100_000,
        totalSupply: null,
        observedAt: time,
        source: "coingecko",
      },
    })),
  };
}
const news = {
  type: "news:item" as const,
  sourceUrl: "https://company.example/feed",
  sourceDisplayName: "Company",
  articleUrl: "https://company.example/release",
  identity: "claim-1",
  title: "Material ETH release",
  cursor: 1,
  publishedAt: new Date(at).toISOString(),
};
const scout = {
  pass: true,
  tickers: ["ETH"],
  event_type: "release",
  published_at: news.publishedAt,
  novelty_0to10: 8,
  reason: "Material.",
};
const analyst = {
  direction: "LONG" as const,
  thesis: "Supplied example.",
  priced_in_pct: 20,
  horizon: "1d",
  invalidation_condition: "Claim withdrawn.",
  confidence_0to1: 0.8,
};
const skeptic = {
  verdict: "NO_OBJECTION",
  strongest_counterargument: "Priced in.",
};
const proposal = {
  action: "BUY",
  ticker: "ETH",
  entry_limit: 101,
  stop_loss: 90,
  take_profit: 120,
  max_hold: "1d",
  rationale: "Example.",
};

test("paper accounting books spread, fees, slippage and a target exit without fake stop-price fills", () => {
  let time = at;
  const broker = new PaperBroker(journal(), () => time, "council", 20_000);
  broker.submit(order);
  broker.mark([quote]);
  expect(broker.current().cash).toBeCloseTo(19499.24975, 6);
  expect(broker.current().positions[0].entry).toBeCloseTo(100.05);
  expect(broker.equity()).toBeCloseTo(19998.74975, 6);
  time += 1000;
  broker.mark([{ ...quote, bid: 120, ask: 120.1, observedAt: time }]);
  expect(broker.current().positions).toEqual([]);
  expect(broker.current().fees).toBeCloseTo(1.09995, 6);
  expect(broker.equity()).toBeCloseTo(20098.35005, 6);
});

for (const action of ["BUY", "SHORT"] as const)
  test(`${action} gap stop closes at the available quote, even while new orders are halted`, () => {
    let time = at;
    const broker = new PaperBroker(journal(), () => time, "council", 20_000);
    broker.configureCosts(0, 0);
    broker.submit({
      ...order,
      action,
      limit: action === "BUY" ? 101 : 99,
      stopLoss: action === "BUY" ? 90 : 110,
      takeProfit: action === "BUY" ? 120 : 80,
    });
    broker.mark([quote]);
    broker.halt("manual");
    time += 1000;
    const gap =
      action === "BUY" ? { bid: 80, ask: 80.1 } : { bid: 130, ask: 130.1 };
    broker.mark([{ ...quote, ...gap, observedAt: time }]);
    expect(broker.current().positions).toEqual([]);
    const fill = broker.current().events.find((e) => e.kind === "fill");
    expect(fill?.data.price).toBe(action === "BUY" ? 80 : 130.1);
    expect(broker.current().manualHalted).toBe(true);
    expect(() => broker.submit({ ...order, id: "new" })).toThrow("halted");
  });

test("a hold-time exit works after a page restart with the same persisted paper account", () => {
  let time = at;
  const log = journal();
  let broker = new PaperBroker(log, () => time, "council", 20_000);
  broker.configureCosts(0, 0);
  broker.submit({ ...order, maxHoldMs: 3_600_000 });
  broker.mark([quote]);
  const cash = broker.current().cash;
  broker = new PaperBroker(log, () => time);
  expect(broker.current().cash).toBe(cash);
  expect(broker.current().positions).toHaveLength(1);
  time += 3_600_000;
  broker.mark([{ ...quote, observedAt: time }]);
  expect(broker.current().positions).toEqual([]);
  expect(
    broker.current().events.find((e) => e.kind === "order")?.data.reason,
  ).toBe("max-hold");
  expect(() => broker.submit(order)).toThrow();
});

test("a discretionary close and a protective exit cannot fill the same position twice", () => {
  let time = at;
  const broker = new PaperBroker(journal(), () => time, "council", 20_000);
  broker.configureCosts(0, 0);
  broker.submit(order);
  broker.mark([quote]);
  time += 1000;
  broker.submit({
    ...order,
    id: "manual-close",
    action: "SELL",
    limit: 110,
    createdAt: time,
  });
  broker.mark([{ ...quote, bid: 120, ask: 120.1, observedAt: time }]);
  expect(broker.current().positions).toEqual([]);
  expect(broker.current().orders).toEqual([]);
  expect(broker.current().events.filter((e) => e.kind === "fill")).toHaveLength(
    1,
  );
  expect(
    broker.current().events.find((e) => e.kind === "cancel")?.data.orderId,
  ).toBe("manual-close");
});

test("daily loss remains latched through recovery, resets at UTC midnight, and counts the overnight gap", () => {
  let time = at;
  const broker = new PaperBroker(journal(), () => time);
  broker.chargeModel(200);
  expect(broker.current().dailyHalted).toBe(true);
  expect(() => broker.resume()).toThrow("UTC");
  time = Date.parse("2026-12-06T00:00:00Z");
  broker.mark([{ ...quote, observedAt: time }]);
  expect(broker.current().dailyHalted).toBe(false);
  expect(broker.current().dayStartEquity).toBe(9800);
  broker.resume();
});

test("journal failures leave the last committed paper account unchanged", () => {
  const log = journal();
  let fail = false;
  const broker = new PaperBroker(
    {
      ...log,
      append(entry) {
        if (fail) throw new Error("disk full");
        log.append(entry);
      },
    },
    () => at,
  );
  const before = broker.current();
  fail = true;
  expect(() => broker.submit(order)).toThrow("disk full");
  expect(broker.current()).toEqual(before);
});

test("stale, future, crossed and backwards quotes cannot produce fills", () => {
  const broker = new PaperBroker(journal(), () => at);
  broker.submit(order);
  for (const bad of [
    { ...quote, observedAt: at - 60_001 },
    { ...quote, observedAt: at + 1 },
    { ...quote, bid: 101 },
    { ...quote, ask: NaN },
  ])
    expect(() => broker.mark([bad])).toThrow();
  expect(broker.current().positions).toEqual([]);
  expect(broker.current().orders).toHaveLength(1);
});

test("modeled slippage cannot fill outside the human-approved limit", () => {
  const broker = new PaperBroker(journal(), () => at);
  broker.submit({ ...order, limit: 100 });
  broker.mark([quote]);
  expect(broker.current().positions).toEqual([]);
  expect(broker.current().orders).toHaveLength(1);
});

test("an opening limit that gaps past its stop is canceled instead of opening an invalid thesis", () => {
  const broker = new PaperBroker(journal(), () => at);
  broker.submit(order);
  broker.mark([{ ...quote, bid: 79.9, ask: 80 }]);
  expect(broker.current().positions).toEqual([]);
  expect(broker.current().orders).toEqual([]);
  expect(
    broker.current().events.find((event) => event.kind === "cancel")?.data
      .reason,
  ).toContain("bracket");
});

test("a legacy journal halt is not silently cleared when creating the paper account", () => {
  const log = journal();
  log.append({ at, kind: "halt", signalId: "manual", data: {} });
  const broker = new PaperBroker(log, () => at);
  expect(broker.current().manualHalted).toBe(true);
  expect(() => broker.submit(order)).toThrow("halted");
});

test("model estimates reduce cash/equity even when the council does not trade", () => {
  const broker = new PaperBroker(journal(), () => at);
  broker.chargeModel(0.05);
  expect(broker.equity()).toBeCloseTo(9999.95);
  expect(broker.current().modelCosts).toBe(0.05);
});

test("full paper flow requires source confirmation and order approval, then fills and exits", async () => {
  let time = at;
  const log = journal();
  const feed = new SyntheticEventFeed();
  feed.start();
  const outputs = [scout, analyst, skeptic, proposal];
  const calls: ChatCompletionOptions[] = [];
  const prefs = preferences();
  prefs.save({
    ...prefs.current(),
    models: {
      scout: "cheap",
      analyst: "strong",
      skeptic: "critical",
      "portfolio-manager": "manager",
    },
  });
  const session = await createPaperCouncilSession({
    events: feed,
    journal: log,
    preferences: prefs,
    now: () => time,
    readMarket: async () => market(time),
    completion: {
      async createChatCompletion(_messages, options) {
        calls.push(options);
        return JSON.stringify(outputs.shift());
      },
    },
  });
  await session.refresh();
  feed.dispatchEvent({
    type: "council:start",
    headlines: news.title,
    newsItems: [news],
  });
  expect(session.council.current().action).toBe("AWAITING_NEWS");
  expect(calls).toHaveLength(0);
  session.council.confirmNews(
    "Checked original release and supplied fundamentals.",
  );
  await expect
    .poll(() => session.council.current().action)
    .toBe("AWAITING_APPROVAL");
  expect(calls.map((call) => call.model)).toEqual([
    "cheap",
    "strong",
    "critical",
    "manager",
  ]);
  expect(session.council.paperAccount()?.orders).toEqual([]);
  await session.council.approve();
  expect(session.council.paperAccount()?.orders).toHaveLength(1);
  time += 1000;
  await session.refresh();
  expect(session.council.paperAccount()?.positions).toHaveLength(1);
  expect(session.council.current().halted).toBe(false);
  time += 1000;
  session.council.markPaperQuotes([
    { ...quote, bid: 121, ask: 121.1, observedAt: time },
  ]);
  expect(session.council.paperAccount()?.positions).toEqual([]);
  expect(session.report().strategies.map((row) => row.strategy)).toEqual([
    "council",
    "analyst-only",
    "buy-and-hold",
  ]);
  expect(session.report().strategies[0].fills).toBe(2);
  expect(session.report().strategies[0].modelCosts).toBeCloseTo(0.04);
  expect(session.report().strategies[1].fills).toBeGreaterThan(0);
  await session.close();
});

test("missing publication metadata cannot be confirmed by the UI path", async () => {
  const feed = new SyntheticEventFeed();
  feed.start();
  const session = await createPaperCouncilSession({
    events: feed,
    journal: journal(),
    preferences: preferences(),
    now: () => at,
    readMarket: async () => market(),
    completion: {
      async createChatCompletion() {
        throw new Error("must not call model");
      },
    },
  });
  feed.dispatchEvent({ type: "council:start", headlines: "No metadata" });
  session.council.confirmNews("I checked");
  expect(session.council.current().action).toBe("NO_TRADE");
  expect(session.council.paperAccount()?.orders).toEqual([]);
  await session.close();
});

test("market failure halts entries but fresh quotes still run protective exits", async () => {
  const feed = new SyntheticEventFeed();
  feed.start();
  let failure = false;
  const session = await createPaperCouncilSession({
    events: feed,
    journal: journal(),
    preferences: preferences(),
    now: () => at,
    readMarket: async () => {
      if (failure) throw new Error("upstream");
      return market();
    },
    completion: {
      async createChatCompletion() {
        return JSON.stringify({ ...scout, pass: false });
      },
    },
  });
  await session.refresh();
  failure = true;
  await expect(session.refresh()).rejects.toThrow();
  expect(session.council.current().halted).toBe(true);
  failure = false;
  await session.refresh();
  expect(session.council.current().halted).toBe(true);
  session.council.resume();
  expect(session.council.current().halted).toBe(false);
  await session.close();
});

test("Mira keeps reviewing news during a market halt without re-enabling orders", async () => {
  const feed = new SyntheticEventFeed();
  feed.start();
  const raw = JSON.stringify({
    summary: "Routine recap.",
    qualifyingHeadlines: [],
  });
  let calls = 0;
  const session = await createPaperCouncilSession({
    events: feed,
    journal: journal(),
    preferences: preferences(),
    now: () => at,
    readMarket: async () => {
      throw new Error("Market unavailable");
    },
    completion: {
      async createChatCompletion() {
        calls++;
        return raw;
      },
    },
  });
  await expect(session.refresh()).rejects.toThrow();
  expect(session.council.current().halted).toBe(true);
  expect(session.council.canReviewNews()).toBe(true);
  await expect(
    session.council.newsCompletion.createChatCompletion(
      [{ role: "user", content: "Supplied headline." }],
      { sessionId: "news-reader:during-halt" },
    ),
  ).resolves.toBe(raw);
  expect(calls).toBe(1);
  expect(session.council.current().halted).toBe(true);
  expect(session.council.paperAccount()?.orders).toEqual([]);
  await session.council.consider({
    signalId: "halted-trade",
    headlines: "Supplied headline.",
    receivedAt: at,
  });
  expect(calls).toBe(1);
  await session.close();
  expect(session.council.canReviewNews()).toBe(false);
  await expect(
    session.council.newsCompletion.createChatCompletion(
      [{ role: "user", content: "After teardown." }],
      { sessionId: "news-reader:closed" },
    ),
  ).rejects.toThrow();
});

test("the market reader rejects stale/invalid API payloads instead of using display spot prices", async () => {
  for (const body of [
    market(at - 60_001),
    { prices: { ETH: 100 } },
    { ...market(), observedAt: at + 1 },
  ]) {
    const fetcher: typeof fetch = async () => Response.json(body);
    await expect(
      readCouncilMarket(undefined, fetcher, () => at),
    ).rejects.toThrow();
  }
  const fetcher: typeof fetch = async () => Response.json(market());
  expect(
    (await readCouncilMarket(undefined, fetcher, () => at)).assets,
  ).toHaveLength(3);
});

test("per-role model selection survives the event completion boundary", async () => {
  const feed = new SyntheticEventFeed();
  feed.start();
  const completion = new EventChatCompletion(feed);
  feed.addEventListener("chat:completion-request", (event) => {
    expect(event.model).toBe("strong-analyst");
    feed.dispatchEvent({
      type: "chat:completion-succeeded",
      requestId: event.requestId,
      sessionId: event.sessionId,
      text: "ok",
    });
  });
  await expect(
    completion.createChatCompletion(
      [{ role: "user", content: "supplied data" }],
      { sessionId: "ai-council:analyst:1", model: "strong-analyst" },
    ),
  ).resolves.toBe("ok");
  completion.close();
});

test("IndexedDB journal transactions survive reopening without replaying paper-account fills", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const journalPath = "/src/agents/council/journal.ts";
    const brokerPath = "/src/agents/council/paper-broker.ts";
    const { openCouncilJournal } = await import(/* @vite-ignore */ journalPath);
    const { PaperBroker } = await import(/* @vite-ignore */ brokerPath);
    const log = await openCouncilJournal();
    const clock = () => 1_797_638_400_000;
    let broker = new PaperBroker(log, clock, "persistence-test");
    broker.chargeModel(1.25);
    await log.flush?.();
    const before = broker.equity();
    log.close?.();
    const reopened = await openCouncilJournal();
    broker = new PaperBroker(reopened, clock, "persistence-test");
    const after = broker.equity();
    reopened.close?.();
    return { before, after };
  });
  expect(result).toEqual({ before: 9998.75, after: 9998.75 });
});

test("baseline reports subtract known costs rather than claiming gross returns", () => {
  const log = journal();
  const council = new PaperBroker(log, () => at);
  const study = new PaperStudy(log, () => at);
  study.mark(market().assets);
  council.chargeModel(2);
  const report = study.report(council);
  expect(report[0].netPnl).toBe(-2);
  expect(report[0].modelCosts).toBe(2);
  expect(report[2].fills).toBe(3);
  expect(report[2].netPnl).toBeLessThan(0);
  expect(report[2].fees).toBeGreaterThan(0);
});
