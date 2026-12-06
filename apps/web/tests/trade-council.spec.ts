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
import { AppSettings } from "../src/settings/app-settings";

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
const sauceObservation = {
  priceUsd: 0.04,
  volume24hUsd: 2_000_000,
  marketCapUsd: 30_000_000,
  fdvUsd: 40_000_000,
  closes: [],
} as const;
const btcObservation = {
  priceUsd: 90_000,
  volume24hUsd: 30_000_000_000,
  marketCapUsd: 1_800_000_000_000,
  fdvUsd: 1_900_000_000_000,
  closes: [],
} as const;

function openCouncil(options?: { newsReaderCooldownMs?: () => number }) {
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
  const handoffs: unknown[] = [];
  const game = new Game({
    completion,
    isCompletionConfigured: () => true,
    readMarketSnapshot: async (signal) => {
      market.signals.push(signal);
      return market.snapshot;
    },
    onHandoff: (signal) => {
      handoffs.push(signal);
    },
    newsReaderCooldownMs: options?.newsReaderCooldownMs,
  });
  const feed = new SyntheticEventFeed();
  const disconnect = game.connect(feed);
  const chat = new CouncilChatSession(feed, completion);
  const speeches: { agentId: string; text: string }[] = [];
  let started = 0;
  let ended = 0;
  feed.addEventListener("character:speak", ({ agentId, text }) =>
    speeches.push({ agentId, text }),
  );
  feed.addEventListener("council:start", () => started++);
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
    game,
    feed,
    calls,
    market,
    handoffs,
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
    started: () => started,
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
    council.reply(1, { signals: [{ ...proposal, priced_in_pct: 60 }] });
    const sable = await council.roleInput(2, "sable");
    expect(sable).toEqual({ ...orin, signal: proposal });
    council.reply(2, { verdict, strongest_counterargument });
    if (verdict !== "BLOCK") {
      const closing = await council.roleInput(3, "orin");
      expect(closing).toEqual({
        ...orin,
        candidates: [
          {
            candidate_id: 1,
            signal: proposal,
            supported_for_swap: true,
            review: { verdict, strongest_counterargument },
          },
        ],
      });
      council.reply(3, {
        action: "SELECT",
        candidate_id: 1,
        asset: proposal.asset,
        direction: proposal.direction,
        ...(verdict === "CAUTION"
          ? { objection_response: "Staking custody expands structural demand." }
          : {}),
        rationale: "Custody demand outweighs the objection.",
      });
    }
    await council.finish();
    expect(council.calls).toHaveLength(verdict === "BLOCK" ? 3 : 4);
    expect(council.market.signals).toHaveLength(1);
    expect(council.speeches).toEqual([
      { agentId: "mira", text: `${news.title} (${source}): ${reason}` },
      { agentId: "orin", text: expect.stringContaining(proposal.thesis) },
      { agentId: "sable", text: `${verdict}: ${strongest_counterargument}` },
      {
        agentId: "orin",
        text: expect.stringMatching(
          verdict === "BLOCK" ? /^NO_TRADE:/ : /^Selected signal:/,
        ),
      },
    ]);
    expect(council.handoffs).toHaveLength(verdict === "BLOCK" ? 0 : 1);
    expect(council.speeches[1].text).toContain("Priced in: not supported");
    expect(council.speeches[1].text).toContain("fully diluted valuation");
    expect(council.chat.current().dialogue).toEqual(council.speeches);
  });
}

test("Orin narrows up to three signals to one original candidate after Sable reviews each separately", async ({
  council,
}) => {
  const observedAt = council.market.snapshot.observedAt;
  council.market.snapshot = {
    observedAt,
    assets: {
      "hedera-hashgraph": council.market.snapshot.assets["hedera-hashgraph"],
      saucerswap: sauceObservation,
      bitcoin: btcObservation,
    },
  };
  const sauceProposal = {
    ...proposal,
    asset: "saucerswap",
    direction: "SELL" as const,
    thesis: "Staking shifts flows away from DEX emissions.",
    confidence_0to1: 0.55,
  };
  const btcProposal = {
    ...proposal,
    asset: "bitcoin",
    direction: "BUY" as const,
    thesis: "Institutional custody spills over into BTC.",
    confidence_0to1: 0.4,
  };
  await council.brief();
  const orin = await council.roleInput(1, "orin");
  council.reply(1, { signals: [proposal, sauceProposal, btcProposal] });

  const sable1 = await council.roleInput(2, "sable");
  expect(sable1).toEqual({ ...orin, signal: proposal });
  council.reply(2, {
    verdict: "CAUTION",
    strongest_counterargument: "Fee capture could lag custody onboarding.",
  });

  const sable2 = await council.roleInput(3, "sable");
  expect(sable2).toEqual({ ...orin, signal: sauceProposal });
  council.reply(3, {
    verdict: "BLOCK",
    strongest_counterargument:
      "News is about HBAR custody, not SAUCE emissions.",
  });

  const sable3 = await council.roleInput(4, "sable");
  expect(sable3).toEqual({ ...orin, signal: btcProposal });
  council.reply(4, {
    verdict: "NO_OBJECTION",
    strongest_counterargument:
      "No direct thesis flaw, though BTC is not on SaucerSwap.",
  });

  const closing = await council.roleInput(5, "orin");
  expect(closing.candidates).toEqual([
    {
      candidate_id: 1,
      signal: proposal,
      supported_for_swap: true,
      review: {
        verdict: "CAUTION",
        strongest_counterargument: "Fee capture could lag custody onboarding.",
      },
    },
    {
      candidate_id: 2,
      signal: sauceProposal,
      supported_for_swap: true,
      review: {
        verdict: "BLOCK",
        strongest_counterargument:
          "News is about HBAR custody, not SAUCE emissions.",
      },
    },
    {
      candidate_id: 3,
      signal: btcProposal,
      supported_for_swap: false,
      review: {
        verdict: "NO_OBJECTION",
        strongest_counterargument:
          "No direct thesis flaw, though BTC is not on SaucerSwap.",
      },
    },
  ]);
  council.reply(5, {
    action: "SELECT",
    candidate_id: 1,
    asset: proposal.asset,
    direction: proposal.direction,
    objection_response:
      "Custody lockups reduce circulating supply regardless of short-term fees.",
    rationale:
      "HBAR is directly supported by the news and quotable on Hedera testnet.",
  });
  await council.finish();
  expect(council.handoffs).toEqual([
    expect.objectContaining({
      candidateId: 1,
      asset: "hedera-hashgraph",
      swapAsset: "HBAR",
      direction: "BUY",
      thesis: proposal.thesis,
      newsItem: {
        sourceUrl: news.sourceUrl,
        identity: news.identity,
        sourceDisplayName: news.sourceDisplayName,
        title: news.title,
      },
      review: {
        verdict: "CAUTION",
        strongestCounterargument: "Fee capture could lag custody onboarding.",
        objectionResponse:
          "Custody lockups reduce circulating supply regardless of short-term fees.",
      },
    }),
  ]);
  expect(council.speeches.at(-1)).toEqual({
    agentId: "orin",
    text: expect.stringContaining("Selected signal: BUY hedera-hashgraph"),
  });
  expect(council.chat.current().dialogue).toEqual(council.speeches);
});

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
  council.reply(1, { signals: [signal] });
  expect(await council.roleInput(2, "sable")).toEqual({ ...orin, signal });
  council.reply(2, { verdict: "NO_OBJECTION", strongest_counterargument });
  await council.roleInput(3, "orin");
  council.reply(3, {
    action: "SELECT",
    candidate_id: 1,
    asset: signal.asset,
    direction: signal.direction,
    rationale: "Supported signal.",
  });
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
  council.reply(1, { signals: [{ ...proposal, news_item: 2 }] });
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
  council.reply(1, { signals: [proposal] });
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
  expect(council.handoffs).toEqual([]);
  expect(council.chat.current().dialogue).toEqual(council.speeches);
  expect(council.ended()).toBe(1);
  expect(council.calls).toHaveLength(3);
});

test("Orin can decline all candidates at proposal or closing without calling unnecessary roles", async ({
  council,
}) => {
  await council.brief();
  await council.roleInput(1, "orin");
  council.reply(1, {
    signals: [
      {
        asset: "hedera-hashgraph",
        direction: "NO_TRADE",
        reason: "Headline lacks concrete demand impact.",
      },
    ],
  });
  await council.finish();
  expect(council.calls).toHaveLength(2);
  expect(council.handoffs).toEqual([]);
  expect(council.speeches.at(-1)).toEqual({
    agentId: "orin",
    text: "NO_TRADE: Headline lacks concrete demand impact.",
  });
});

test("Orin declining all candidates after Sable review speaks NO_TRADE and produces no handoff", async ({
  council,
}) => {
  await council.brief();
  await council.roleInput(1, "orin");
  council.reply(1, { signals: [proposal] });
  await council.roleInput(2, "sable");
  council.reply(2, { verdict: "CAUTION", strongest_counterargument });
  await council.roleInput(3, "orin");
  council.reply(3, {
    action: "NO_TRADE",
    reason: "The objection outweighs the expected upside.",
  });
  await council.finish();
  expect(council.calls).toHaveLength(4);
  expect(council.handoffs).toEqual([]);
  expect(council.speeches.at(-1)).toEqual({
    agentId: "orin",
    text: "NO_TRADE: The objection outweighs the expected upside.",
  });
  expect(council.chat.current().dialogue).toEqual(council.speeches);
});

test("unsupported assets can be discussed by Orin and Sable but cannot reach the handoff", async ({
  council,
}) => {
  council.market.snapshot = {
    observedAt: council.market.snapshot.observedAt,
    assets: {
      bitcoin: btcObservation,
    },
  };
  const btcSignal = {
    ...proposal,
    asset: "bitcoin",
    thesis: "Institutional custody lifts BTC sentiment.",
  };
  await council.brief();
  await council.roleInput(1, "orin");
  council.reply(1, { signals: [btcSignal] });
  await council.roleInput(2, "sable");
  council.reply(2, {
    verdict: "NO_OBJECTION",
    strongest_counterargument: "Macro sensitivity remains high.",
  });
  const closing = await council.roleInput(3, "orin");
  expect(closing.candidates[0].supported_for_swap).toBe(false);
  council.reply(3, {
    action: "SELECT",
    candidate_id: 1,
    asset: "bitcoin",
    direction: "BUY",
    rationale: "Attempting to hand off unsupported BTC.",
  });
  await council.finish();
  expect(council.handoffs).toEqual([]);
  expect(council.speeches).toEqual([
    { agentId: "mira", text: `${news.title} (${source}): ${reason}` },
    { agentId: "orin", text: expect.stringContaining(btcSignal.thesis) },
    {
      agentId: "sable",
      text: "NO_OBJECTION: Macro sensitivity remains high.",
    },
    {
      agentId: "orin",
      text: expect.stringMatching(/^NO_TRADE:.*bitcoin.*not supported/),
    },
  ]);
});

for (const rejection of [
  {
    name: "a blocked candidate",
    review: { verdict: "BLOCK", strongest_counterargument },
    closing: {
      action: "SELECT",
      candidate_id: 1,
      asset: proposal.asset,
      direction: proposal.direction,
      rationale: "Trying to override Sable's block.",
    },
    pattern: /^NO_TRADE:.*blocked/,
  },
  {
    name: "a CAUTION candidate without an objection response",
    review: { verdict: "CAUTION", strongest_counterargument },
    closing: {
      action: "SELECT",
      candidate_id: 1,
      asset: proposal.asset,
      direction: proposal.direction,
      rationale: "Ignoring the caution.",
    },
    pattern: /^NO_TRADE:.*respond to Sable's caution/,
  },
  {
    name: "a CAUTION candidate with a blank objection response",
    review: { verdict: "CAUTION", strongest_counterargument },
    closing: {
      action: "SELECT",
      candidate_id: 1,
      asset: proposal.asset,
      direction: proposal.direction,
      objection_response: "   ",
      rationale: "Blank response.",
    },
    pattern: /^NO_TRADE:/,
  },
  {
    name: "an altered direction at closing",
    review: { verdict: "NO_OBJECTION", strongest_counterargument },
    closing: {
      action: "SELECT",
      candidate_id: 1,
      asset: proposal.asset,
      direction: "SELL",
      rationale: "Flipped direction.",
    },
    pattern: /^NO_TRADE:.*altered/,
  },
  {
    name: "an altered asset at closing",
    review: { verdict: "NO_OBJECTION", strongest_counterargument },
    closing: {
      action: "SELECT",
      candidate_id: 1,
      asset: "saucerswap",
      direction: proposal.direction,
      rationale: "Substituted asset.",
    },
    pattern: /^NO_TRADE:.*altered/,
  },
  {
    name: "an altered thesis at closing",
    review: { verdict: "NO_OBJECTION", strongest_counterargument },
    closing: {
      action: "SELECT",
      candidate_id: 1,
      asset: proposal.asset,
      direction: proposal.direction,
      thesis: "Rewritten thesis at the last second.",
      rationale: "Changed thesis.",
    },
    pattern: /^NO_TRADE:.*altered/,
  },
  {
    name: "a newly introduced candidate_id at closing",
    review: { verdict: "NO_OBJECTION", strongest_counterargument },
    closing: {
      action: "SELECT",
      candidate_id: 3,
      asset: "saucerswap",
      direction: "BUY",
      rationale: "Invented new candidate.",
    },
    pattern: /^NO_TRADE:.*did not match an original candidate/,
  },
  {
    name: "multiple closing selections or nested signal tampering",
    review: { verdict: "NO_OBJECTION", strongest_counterargument },
    closing: {
      action: "SELECT",
      candidate_id: 1,
      signal: { asset: "saucerswap", direction: "SELL" },
      rationale: "Nested override.",
    },
    pattern: /^NO_TRADE:/,
  },
] as const) {
  test(`the handoff gate rejects ${rejection.name}`, async ({ council }) => {
    const sauceSignal = {
      ...proposal,
      asset: "saucerswap",
      direction: "SELL" as const,
      thesis: "DEX volumes compress.",
    };
    council.market.snapshot = {
      observedAt: council.market.snapshot.observedAt,
      assets: {
        ...council.market.snapshot.assets,
        saucerswap: sauceObservation,
      },
    };
    await council.brief();
    await council.roleInput(1, "orin");
    council.reply(1, { signals: [proposal, sauceSignal] });
    await council.roleInput(2, "sable");
    council.reply(2, rejection.review);
    await council.roleInput(3, "sable");
    council.reply(3, {
      verdict: "NO_OBJECTION",
      strongest_counterargument: "Minor liquidity risk.",
    });
    await council.roleInput(4, "orin");
    council.reply(4, rejection.closing);
    await council.finish();
    expect(council.handoffs).toEqual([]);
    expect(council.speeches.at(-1)?.text).toMatch(rejection.pattern);
  });
}

for (const malformed of [
  {
    name: "more than three signals",
    reply: {
      signals: [
        proposal,
        { ...proposal, thesis: "Second." },
        { ...proposal, thesis: "Third." },
        { ...proposal, thesis: "Fourth." },
      ],
    },
  },
  {
    name: "a swap pair instead of an asset signal",
    reply: {
      signals: [{ ...proposal, asset: "HBAR/USDC" }],
    },
  },
  {
    name: "an empty signals list",
    reply: { signals: [] },
  },
  {
    name: "a shortlist mixing a valid signal with an ungrounded one",
    reply: {
      signals: [proposal, { ...proposal, asset: "nonexistent-asset" }],
    },
  },
  {
    name: "a malformed JSON string",
    raw: "{not valid json",
  },
] as const) {
  test(`no eligible candidate is fabricated from ${malformed.name}`, async ({
    council,
  }) => {
    await council.brief();
    await council.roleInput(1, "orin");
    if ("raw" in malformed) {
      council.calls[1].resolve(malformed.raw ?? "");
    } else {
      council.reply(1, malformed.reply);
    }
    await council.finish();
    expect(council.calls).toHaveLength(2);
    expect(council.handoffs).toEqual([]);
    expect(council.speeches.at(-1)?.text).toMatch(/^NO_TRADE:/);
  });
}

test("a failed Sable review on the second candidate ends with NO_TRADE and skips closing", async ({
  council,
}) => {
  await council.brief();
  await council.roleInput(1, "orin");
  council.reply(1, {
    signals: [
      proposal,
      { ...proposal, direction: "SELL", thesis: "Alt view." },
    ],
  });
  await council.roleInput(2, "sable");
  council.reply(2, { verdict: "NO_OBJECTION", strongest_counterargument });
  await council.roleInput(3, "sable");
  council.calls[3].resolve(
    JSON.stringify({ verdict: "MAYBE", strongest_counterargument }),
  );
  await council.finish();
  expect(council.calls).toHaveLength(4);
  expect(council.handoffs).toEqual([]);
  expect(council.speeches.at(-1)?.text).toMatch(/^NO_TRADE: Sable/);
});

test("a late Orin closing completion cannot speak or hand off after timeout", async ({
  council,
}) => {
  await council.brief();
  await council.roleInput(1, "orin");
  council.reply(1, { signals: [proposal] });
  await council.roleInput(2, "sable");
  council.reply(2, { verdict: "NO_OBJECTION", strongest_counterargument });
  await council.roleInput(3, "orin");
  await council.tick(44_999);
  expect(council.speeches).toHaveLength(3);
  await council.tick(1);
  expect(council.speeches.at(-1)?.text).toMatch(
    /^NO_TRADE:.*timed out.*Orin's closing choice/,
  );
  await council.finish();
  council.reply(3, {
    action: "SELECT",
    candidate_id: 1,
    asset: proposal.asset,
    direction: proposal.direction,
    rationale: "Too late.",
  });
  await council.tick(50_000);
  expect(council.handoffs).toEqual([]);
  expect(council.ended()).toBe(1);
  expect(council.chat.current().dialogue).toEqual(council.speeches);
});

test("queued News Items wait in the Mailbox through an active Council and 30-second default sleep, then trigger pickup on wake-up", async ({
  council,
}) => {
  await council.brief();
  await council.roleInput(1, "orin");

  const duringMeeting: NewsItem = {
    ...news,
    identity: "queued-during-meeting",
    cursor: 2,
    title: "Exchange upgrades HBAR custody",
  };
  expect(council.feed.dispatchEvent(duringMeeting)).toBe(true);
  await council.until(() => council.game.news.mailbox.count === 1);
  expect(council.calls).toHaveLength(2);

  council.reply(1, { signals: [proposal] });
  await council.roleInput(2, "sable");
  council.reply(2, { verdict: "NO_OBJECTION", strongest_counterargument });
  await council.roleInput(3, "orin");
  council.reply(3, {
    action: "SELECT",
    candidate_id: 1,
    asset: proposal.asset,
    direction: proposal.direction,
    rationale: "Proceeding with custody thesis.",
  });
  await council.finish();
  expect(council.game.news.mailbox.count).toBe(1);
  expect(council.calls).toHaveLength(4);

  const duringCooldown: NewsItem = {
    ...news,
    identity: "queued-during-cooldown",
    cursor: 3,
    title: "Second HBAR institutional mandate",
  };
  expect(council.feed.dispatchEvent(duringCooldown)).toBe(true);
  let cooldownElapsedMs = 0;
  while (council.game.news.mailbox.count < 2) {
    await council.tick(100);
    cooldownElapsedMs += 100;
  }

  // Right before 30 seconds elapse, Mira is still sleeping and mail remains unread.
  const remainingBeforeWake = 29_999 - cooldownElapsedMs;
  expect(remainingBeforeWake).toBeGreaterThan(0);
  await council.tick(remainingBeforeWake);
  expect(council.game.newsReader.state.activity).toBe("sleeping");
  expect(council.game.news.mailbox.count).toBe(2);
  expect(council.calls).toHaveLength(4);
  expect(council.started()).toBe(1);

  // At exactly 30 seconds, Mira wakes up and checks the Mailbox without another delivery.
  await council.tick(1);
  expect(council.game.newsReader.state.activity).not.toBe("sleeping");
  await council.until(() => !council.game.news.mailbox.hasUnread());
  await council.until(() => council.calls.length === 5);
  const wakeupPrompt = council.calls[4].messages
    .map((m) => m.content)
    .join("\n");
  expect(wakeupPrompt).toContain("Exchange upgrades HBAR custody");
  expect(wakeupPrompt).toContain("Second HBAR institutional mandate");
  expect(council.started()).toBe(1);

  council.reply(4, {
    summary: "Second custody wave.",
    qualifyingHeadlines: [
      {
        source,
        headline: "Exchange upgrades HBAR custody",
        whyItMatters: reason,
      },
    ],
  });
  await council.until(() => council.started() === 2);
  expect(council.ended()).toBe(1);
});

test("an overlapping council:start during an active Council is ignored and does not interrupt the debate", async ({
  council,
}) => {
  await council.brief();
  await council.roleInput(1, "orin");

  expect(
    council.feed.dispatchEvent({
      type: "council:start",
      headlines: "Overlapping Council attempt",
    }),
  ).toBe(true);
  await council.tick(5_000);
  expect(
    council.speeches.some((s) => s.text === "Overlapping Council attempt"),
  ).toBe(false);
  expect(council.ended()).toBe(0);

  council.reply(1, { signals: [proposal] });
  await council.roleInput(2, "sable");
  council.reply(2, { verdict: "NO_OBJECTION", strongest_counterargument });
  await council.roleInput(3, "orin");
  council.reply(3, {
    action: "SELECT",
    candidate_id: 1,
    asset: proposal.asset,
    direction: proposal.direction,
    rationale: "Proceeding without interruption.",
  });
  await council.finish();
  expect(council.handoffs).toHaveLength(1);
});

test("zero cooldown skips sleeping and processes queued News Items serially after council:end", async () => {
  const settings = new AppSettings();
  settings.save(
    { baseUrl: "https://api.example.com/v1", model: "m", apiKey: "k" },
    "",
    "",
    false,
    { sleepSeconds: 0 },
  );
  const council = openCouncil({
    newsReaderCooldownMs: () => settings.council.current().sleepSeconds * 1_000,
  });

  try {
    await council.brief();
    await council.roleInput(1, "orin");

    const queued: NewsItem = {
      ...news,
      identity: "zero-cooldown-queued",
      cursor: 2,
      title: "HBAR liquidity program expands",
    };
    expect(council.feed.dispatchEvent(queued)).toBe(true);
    await council.until(() => council.game.news.mailbox.count === 1);
    expect(council.calls).toHaveLength(2);
    expect(council.started()).toBe(1);

    council.reply(1, { signals: [proposal] });
    await council.roleInput(2, "sable");
    council.reply(2, { verdict: "NO_OBJECTION", strongest_counterargument });
    await council.roleInput(3, "orin");
    council.reply(3, {
      action: "SELECT",
      candidate_id: 1,
      asset: proposal.asset,
      direction: proposal.direction,
      rationale: "Proceeding.",
    });
    await council.finish();

    expect(council.game.newsReader.state.activity).not.toBe("sleeping");
    await council.until(() => !council.game.news.mailbox.hasUnread());
    await council.until(() => council.calls.length === 5);
    expect(
      council.calls[4].messages.map((m) => m.content).join("\n"),
    ).toContain("HBAR liquidity program expands");
    expect(council.started()).toBe(1);

    council.reply(4, {
      summary: "Liquidity program.",
      qualifyingHeadlines: [
        {
          source,
          headline: "HBAR liquidity program expands",
          whyItMatters: reason,
        },
      ],
    });
    await council.until(() => council.started() === 2);
  } finally {
    council.close();
  }
});

test("lowering sleep duration to 0 in Settings wakes a sleeping News Reader immediately", async () => {
  const settings = new AppSettings();
  const council = openCouncil({
    newsReaderCooldownMs: () => settings.council.current().sleepSeconds * 1_000,
  });

  try {
    await council.brief();
    await council.roleInput(1, "orin");
    council.reply(1, {
      signals: [
        {
          asset: "hedera-hashgraph",
          direction: "NO_TRADE",
          reason: "Insufficient catalyst.",
        },
      ],
    });
    await council.finish();

    expect(
      council.feed.dispatchEvent({
        ...news,
        identity: "wake-on-settings-change",
        cursor: 2,
        title: "HBAR treasury integration",
      }),
    ).toBe(true);
    await council.until(() => council.game.news.mailbox.count === 1);
    await council.tick(5_000);
    expect(council.game.newsReader.state.activity).toBe("sleeping");
    expect(council.calls).toHaveLength(2);

    settings.save(
      { baseUrl: "https://api.example.com/v1", model: "m", apiKey: "k" },
      "",
      "",
      false,
      { sleepSeconds: 0 },
    );
    await council.tick(100);
    expect(council.game.newsReader.state.activity).not.toBe("sleeping");
    await council.until(() => council.calls.length === 3);
    expect(
      council.calls[2].messages.map((m) => m.content).join("\n"),
    ).toContain("HBAR treasury integration");
  } finally {
    council.close();
  }
});

test("cooldown applies after NO_TRADE and debate timeout without automatically rerunning the failed Council", async () => {
  // 1. Debate stage timeout: cools down for 30s and does not rerun without new mail.
  const timedOut = openCouncil();
  try {
    await timedOut.brief();
    await timedOut.roleInput(1, "orin");
    await timedOut.tick(45_000);
    await timedOut.finish();
    expect(timedOut.speeches.at(-1)?.text).toMatch(/^NO_TRADE:.*timed out/);

    await timedOut.tick(10_000);
    expect(timedOut.game.newsReader.state.activity).toBe("sleeping");
    await timedOut.tick(30_000);
    expect(timedOut.game.newsReader.state.activity).toBe("idle");
    expect(timedOut.calls).toHaveLength(2);
    expect(timedOut.started()).toBe(1);
  } finally {
    timedOut.close();
  }

  // 2. NO_TRADE meeting: holds new mail through 30s cooldown, then checks on wake-up.
  const noTrade = openCouncil();
  try {
    await noTrade.brief();
    await noTrade.roleInput(1, "orin");
    noTrade.reply(1, { signals: [proposal] });
    await noTrade.roleInput(2, "sable");
    noTrade.reply(2, { verdict: "BLOCK", strongest_counterargument });
    await noTrade.finish();
    expect(noTrade.speeches.at(-1)?.text).toMatch(/^NO_TRADE:/);

    expect(
      noTrade.feed.dispatchEvent({
        ...news,
        identity: "after-no-trade",
        cursor: 2,
        title: "HBAR clearing approval",
      }),
    ).toBe(true);
    let elapsedMs = 0;
    while (noTrade.game.news.mailbox.count < 1) {
      await noTrade.tick(100);
      elapsedMs += 100;
    }
    await noTrade.tick(29_999 - elapsedMs);
    expect(noTrade.game.newsReader.state.activity).toBe("sleeping");
    expect(noTrade.game.news.mailbox.count).toBe(1);
    expect(noTrade.calls).toHaveLength(3);

    await noTrade.tick(1);
    await noTrade.until(() => noTrade.calls.length === 4);
    expect(
      noTrade.calls[3].messages.map((m) => m.content).join("\n"),
    ).toContain("HBAR clearing approval");
  } finally {
    noTrade.close();
  }
});

test("Council seating timeout applies cooldown without automatically rerunning the failed Council", async () => {
  const council = openCouncil();
  try {
    expect(council.feed.dispatchEvent(news)).toBe(true);
    await council.until(() => council.calls.length === 1);

    for (let i = 0; i < 13; i++) {
      council.feed.dispatchEvent({
        type: "character:speak",
        agentId: "orin",
        text: `Busy ${i}`,
      });
    }
    council.reply(0, {
      summary: "News relevant to HBAR.",
      qualifyingHeadlines: [
        { source, headline: news.title, whyItMatters: reason },
      ],
    });
    await council.until(() => council.started() === 1);

    await council.tick(30_000);
    await council.finish();
    expect(council.game.news.mailbox.count).toBe(1);

    await council.tick(10_000);
    expect(council.game.newsReader.state.activity).toBe("sleeping");
    await council.tick(30_000);
    expect(council.game.newsReader.state.activity).toBe("idle");
    expect(council.calls).toHaveLength(1);
    expect(council.started()).toBe(1);
  } finally {
    council.close();
  }
});
