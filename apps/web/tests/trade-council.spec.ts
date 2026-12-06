import { test as base, expect } from "@playwright/test";
import type { Events } from "@swarmex/events";
import { dayMs, type MarketSnapshot, utcDay } from "@swarmex/market-data";
import { CouncilChatSession } from "../src/chat/council-chat-session";
import type {
  ChatCompletionOptions,
  ChatMessage,
} from "../src/game/completion/chat-completion";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { Game } from "../src/game/game";

type NewsItem = Extract<Events, { type: "news:item" }>;
const source = "Lantern Wire";
const news: NewsItem = {
  type: "news:item",
  sourceUrl: "https://lantern.example/feed",
  sourceDisplayName: source,
  identity: "custody",
  cursor: 1,
  title: "Major custodian launches HBAR staking",
};
const rumor: NewsItem = {
  ...news,
  identity: "rumor",
  cursor: 2,
  title: "Unverified HBAR buyback",
  verificationStatus: "UNCONFIRMED",
};
const falseReport: NewsItem = {
  ...news,
  identity: "false",
  cursor: 3,
  title: "False HBAR burn",
  verificationStatus: "FALSE",
};
const proposal = {
  asset: "hedera-hashgraph",
  direction: "BUY",
  thesis: "Institutional HBAR staking custody could increase spot demand.",
  priced_in_pct: null,
  horizon: "Two weeks",
  invalidation_condition: "Custody rollout is canceled",
  confidence_0to1: 0.7,
  news_item: 1,
};
const strongest_counterargument = "The launch may already be priced in.";
const reason = "Institutional access could increase demand.";

function openCouncil() {
  const calls: {
    messages: readonly ChatMessage[];
    options: ChatCompletionOptions;
    resolve: (raw: string) => void;
    reject: (error: Error) => void;
  }[] = [];
  const completion = {
    createChatCompletion(
      messages: readonly ChatMessage[],
      options: ChatCompletionOptions,
    ) {
      return new Promise<string>((resolve, reject) =>
        calls.push({ messages, options, resolve, reject }),
      );
    },
  };
  const snapshot: MarketSnapshot = {
    observedAt: new Date().toISOString(),
    assets: {
      "hedera-hashgraph": {
        priceUsd: 0.12,
        volume24hUsd: 20_000_000,
        marketCapUsd: 4_500_000_000,
        fdvUsd: null,
        closes: [],
      },
    },
  };
  const market = { snapshot, signals: [] as AbortSignal[] };
  const game = new Game({
    completion,
    isCompletionConfigured: () => true,
    readMarketSnapshot: async (signal) => {
      market.signals.push(signal);
      return market.snapshot;
    },
  });
  const feed = new SyntheticEventFeed();
  const disconnect = game.connect(feed);
  const chat = new CouncilChatSession(feed, completion);
  const speeches: { agentId: string; text: string }[] = [];
  let ended = 0;
  feed.addEventListener("character:speak", ({ agentId, text }) =>
    speeches.push({ agentId, text }),
  );
  feed.addEventListener("council:end", () => ended++);
  feed.start();

  async function tick(elapsedMs: number) {
    game.advance(elapsedMs);
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  async function until(predicate: () => boolean) {
    for (let step = 0; step < 400 && !predicate(); step++) await tick(100);
    expect(predicate()).toBe(true);
  }
  async function brief(items: readonly NewsItem[] = [news]) {
    for (const item of items) expect(feed.dispatchEvent(item)).toBe(true);
    await until(() => calls.length === 1);
    expect(calls[0].options.sessionId).toMatch(/^news-reader:/);
    reply(0, {
      summary: "News relevant to HBAR.",
      qualifyingHeadlines: items.map((item) => ({
        source,
        headline: item.title,
        whyItMatters: reason,
      })),
    });
    await until(() => speeches.length === 1);
    await tick(5_000);
  }
  function reply(index: number, output: unknown) {
    calls[index].resolve(JSON.stringify(output));
  }
  async function roleInput(index: number, role: string) {
    await until(() => calls.length > index);
    const { options, messages } = calls[index];
    expect(options).toEqual({
      sessionId: expect.stringMatching(`^council-${role}:`),
    });
    return JSON.parse(
      messages.find((message) => message.role === "user")?.content ?? "",
    );
  }
  async function finish() {
    await until(() => ended === 1);
    expect(ended).toBe(1);
  }
  return {
    calls,
    market,
    speeches,
    chat,
    tick,
    until,
    brief,
    reply,
    roleInput,
    finish,
    close() {
      chat.close();
      disconnect();
      feed.stop();
    },
    ended: () => ended,
  };
}

const test = base.extend<{ council: ReturnType<typeof openCouncil> }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires fixture arguments to be destructured.
  council: async ({}, use) => {
    const council = openCouncil();
    try {
      await use(council);
    } finally {
      council.close();
    }
  },
});

for (const verdict of ["NO_OBJECTION", "BLOCK", "CAUTION"] as const) {
  test(`Council speaks and logs one debate (${verdict}) without a recap or action`, async ({
    council,
  }) => {
    await council.brief();
    const orin = await council.roleInput(1, "orin");
    expect(orin).toEqual({
      news: [
        {
          news_item: 1,
          sourceUrl: news.sourceUrl,
          identity: "custody",
          sourceDisplayName: source,
          title: news.title,
        },
      ],
      observedAt: council.market.snapshot.observedAt,
      assets: [
        {
          asset: "hedera-hashgraph",
          market: {
            priceUsd: 0.12,
            volume24hUsd: 20_000_000,
            marketCapUsd: 4_500_000_000,
            fdvUsd: null,
            indicators: {
              return1d: null,
              return7d: null,
              return30d: null,
              sma50Usd: null,
              sma200Usd: null,
              rsi14: null,
              meanAbsDailyMove14: null,
            },
          },
          missing: ["daily close indicators", "fully diluted valuation"],
        },
      ],
      notProvided: expect.arrayContaining([
        expect.stringContaining("route liquidity"),
      ]),
    });
    council.reply(1, { ...proposal, priced_in_pct: 60 });
    const sable = await council.roleInput(2, "sable");
    expect(sable).toEqual({ ...orin, signal: proposal });
    council.reply(2, { verdict, strongest_counterargument });
    await council.finish();
    expect(council.calls).toHaveLength(3);
    expect(council.market.signals).toHaveLength(1);
    expect(council.speeches).toEqual([
      { agentId: "mira", text: `${news.title} (${source}): ${reason}` },
      { agentId: "orin", text: expect.stringContaining(proposal.thesis) },
      { agentId: "sable", text: `${verdict}: ${strongest_counterargument}` },
      {
        agentId: "orin",
        text: expect.stringMatching(
          verdict === "NO_OBJECTION" ? /received no objection/ : /^NO_TRADE:/,
        ),
      },
    ]);
    expect(council.speeches[1].text).toContain("Priced in: not supported");
    expect(council.speeches[1].text).toContain("fully diluted valuation");
    expect(council.chat.current().dialogue).toEqual(council.speeches);
  });
}

test("Orin and Sable receive indicators, not the daily close series", async ({
  council,
}) => {
  const observedAt = council.market.snapshot.observedAt;
  const today = utcDay(Date.parse(observedAt));
  council.market.snapshot = {
    observedAt,
    assets: {
      "hedera-hashgraph": {
        priceUsd: 150,
        volume24hUsd: null,
        marketCapUsd: null,
        fdvUsd: null,
        // Six closes at $100, then $125 and $150: +50% in 7d, +20% in 1d.
        closes: [100, 100, 100, 100, 100, 100, 125, 150].map((priceUsd, i) => ({
          at: today - (8 - i) * dayMs,
          priceUsd,
        })),
      },
    },
  };
  await council.brief();
  const orin = await council.roleInput(1, "orin");
  expect(orin.assets[0].market.indicators.return1d).toBeCloseTo(0.2);
  expect(orin.assets[0].market.indicators.return7d).toBe(0.5);
  expect(orin.assets[0].market.indicators.return30d).toBeNull();
  expect(orin.assets[0].market.indicators.rsi14).toBeNull();
  expect(orin.assets[0].market).not.toHaveProperty("closes");
  const signal = { ...proposal, priced_in_pct: 50 };
  council.reply(1, signal);
  expect(await council.roleInput(2, "sable")).toEqual({ ...orin, signal });
  council.reply(2, { verdict: "NO_OBJECTION", strongest_counterargument });
  await council.finish();
});

test("only delivered, eligible news can support a signal even when Mira selects excluded items", async ({
  council,
}) => {
  await council.brief([news, rumor, falseReport]);
  const input = await council.roleInput(1, "orin");
  expect(input.news).toEqual([
    expect.objectContaining({
      news_item: 1,
      identity: "custody",
      title: news.title,
    }),
  ]);
  council.reply(1, { ...proposal, news_item: 2 });
  await council.finish();
  expect(council.speeches.at(-1)?.text).toMatch(/^NO_TRADE:.*news evidence/);
  expect(council.calls).toHaveLength(2);
});

test("an entirely ineligible batch ends without consulting the market or debate roles", async ({
  council,
}) => {
  await council.brief([rumor, falseReport]);
  await council.finish();
  expect(council.speeches.at(-1)?.text).toMatch(/^NO_TRADE:.*No eligible news/);
  expect(council.calls).toHaveLength(1);
  expect(council.market.signals).toHaveLength(0);
});

for (const unusable of ["stale", "empty"] as const) {
  test(`the Council declines to debate with ${unusable} market evidence`, async ({
    council,
  }) => {
    council.market.snapshot =
      unusable === "stale"
        ? { ...council.market.snapshot, stale: true }
        : { ...council.market.snapshot, assets: {} };
    await council.brief();
    await council.finish();
    expect(council.speeches.at(-1)?.text).toMatch(
      /^NO_TRADE:.*market evidence/,
    );
    expect(council.calls).toHaveLength(1);
  });
}

test("a failed Orin completion speaks a NO_TRADE reason and never calls Sable", async ({
  council,
}) => {
  await council.brief();
  await council.roleInput(1, "orin");
  council.calls[1].reject(new Error("provider unavailable"));
  await council.finish();
  expect(council.speeches.at(-1)?.text).toMatch(/^NO_TRADE: Orin/);
  await council.tick(50_000);
  expect(council.ended()).toBe(1);
  expect(council.calls).toHaveLength(2);
});

test("a late Sable completion cannot speak or restart a timed-out Council", async ({
  council,
}) => {
  await council.brief();
  await council.roleInput(1, "orin");
  council.reply(1, proposal);
  await council.roleInput(2, "sable");
  await council.tick(44_999);
  expect(council.speeches).toHaveLength(2);
  await council.tick(1);
  expect(council.speeches.at(-1)?.text).toMatch(/^NO_TRADE:.*timed out.*Sable/);
  await council.finish();
  council.reply(2, { verdict: "NO_OBJECTION", strongest_counterargument });
  await council.tick(50_000);
  expect(council.market.signals[0].aborted).toBe(true);
  expect(council.speeches.map(({ agentId }) => agentId)).toEqual([
    "mira",
    "orin",
    "orin",
  ]);
  expect(council.chat.current().dialogue).toEqual(council.speeches);
  expect(council.ended()).toBe(1);
  expect(council.calls).toHaveLength(3);
});
