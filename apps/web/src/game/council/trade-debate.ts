import * as t from "@sinclair/typebox";
import type { Events } from "@swarmex/events";
import {
  type MarketSnapshot,
  marketSnapshotMaxAgeMs,
} from "@swarmex/market-data";
import { calculateCloseIndicators } from "../../market/close-indicators";
import type { ChatCompletion } from "../completion/chat-completion";
import { requestRoleOutput } from "./role-completion";

type CouncilStart = Extract<Events, { type: "council:start" }>;
type EligibleNewsItem = NonNullable<CouncilStart["eligibleNews"]>[number];

export type SupportedSwapAsset = "HBAR" | "WHBAR" | "SAUCE" | "USDC";

export type TradeSignalHandoff = Readonly<{
  candidateId: number;
  asset: string;
  swapAsset: SupportedSwapAsset;
  direction: "BUY" | "SELL";
  thesis: string;
  pricedInPct: number | null;
  horizon: string;
  invalidationCondition: string;
  confidence0to1: number;
  newsItem: EligibleNewsItem;
  review: Readonly<{
    verdict: "CAUTION" | "NO_OBJECTION";
    strongestCounterargument: string;
    objectionResponse?: string;
  }>;
  rationale: string;
  observedAt: string;
  marketAssets: readonly AssetEvidence[];
}>;

export type DebateOptions = Readonly<{
  completion: ChatCompletion;
  readMarketSnapshot: (signal: AbortSignal) => Promise<MarketSnapshot>;
  now?: () => number;
}>;

export type DebateLine = Readonly<{
  agentId: "orin" | "sable";
  text: string;
  closesDebate?: true;
  nextTurn?: string;
  handoff?: TradeSignalHandoff;
}>;

export const firstDebateTurn = "market evidence or Orin's signal";

const nonBlank = t.String({ pattern: "\\S" });
const pricedInSchema = t.Union([
  t.Number({ minimum: 0, maximum: 100 }),
  t.Null(),
]);
const signalFields = {
  asset: nonBlank,
  thesis: nonBlank,
  priced_in_pct: pricedInSchema,
  horizon: nonBlank,
  invalidation_condition: nonBlank,
  confidence_0to1: t.Number({ minimum: 0, maximum: 1 }),
  news_item: t.Integer({ minimum: 1 }),
};
const optionalSignalFields = {
  asset: t.Optional(signalFields.asset),
  direction: t.Optional(t.Union([t.Literal("BUY"), t.Literal("SELL")])),
  thesis: t.Optional(signalFields.thesis),
  priced_in_pct: t.Optional(signalFields.priced_in_pct),
  horizon: t.Optional(signalFields.horizon),
  invalidation_condition: t.Optional(signalFields.invalidation_condition),
  confidence_0to1: t.Optional(signalFields.confidence_0to1),
  news_item: t.Optional(signalFields.news_item),
};
const signalSchema = t.Object(
  {
    ...signalFields,
    direction: t.Union([t.Literal("BUY"), t.Literal("SELL")]),
  },
  { additionalProperties: false },
);
const declinedEntrySchema = t.Object(
  {
    ...optionalSignalFields,
    direction: t.Literal("NO_TRADE"),
    reason: t.Optional(nonBlank),
  },
  { additionalProperties: false },
);
const noSignalSchema = t.Object(
  {
    direction: t.Literal("NO_TRADE"),
    reason: nonBlank,
  },
  { additionalProperties: false },
);
const proposalSchema = t.Union([
  t.Object(
    {
      signals: t.Array(t.Union([signalSchema, declinedEntrySchema]), {
        minItems: 1,
        maxItems: 3,
      }),
    },
    { additionalProperties: false },
  ),
  noSignalSchema,
]);
const objectionSchema = t.Object(
  {
    verdict: t.Union([
      t.Literal("BLOCK"),
      t.Literal("CAUTION"),
      t.Literal("NO_OBJECTION"),
    ]),
    strongest_counterargument: nonBlank,
  },
  { additionalProperties: false },
);
const closingSelectSchema = t.Object(
  {
    action: t.Literal("SELECT"),
    candidate_id: t.Integer({ minimum: 1 }),
    ...optionalSignalFields,
    objection_response: t.Optional(nonBlank),
    rationale: nonBlank,
  },
  { additionalProperties: false },
);
const closingDeclineSchema = t.Object(
  {
    action: t.Literal("NO_TRADE"),
    reason: nonBlank,
  },
  { additionalProperties: false },
);
const closingSchema = t.Union([closingSelectSchema, closingDeclineSchema]);

type RawSignal = t.Static<typeof signalSchema>;
type Proposal = t.Static<typeof proposalSchema>;
type Objection = t.Static<typeof objectionSchema>;
type ClosingChoice = t.Static<typeof closingSchema>;
type ClosingSelection = t.Static<typeof closingSelectSchema>;

const supportedSwapAssets = new Map<string, SupportedSwapAsset>([
  ["hedera-hashgraph", "HBAR"],
  ["saucerswap", "SAUCE"],
  ["usd-coin", "USDC"],
  ["HBAR", "HBAR"],
  ["WHBAR", "WHBAR"],
  ["SAUCE", "SAUCE"],
  ["USDC", "USDC"],
]);

const indicatorNote =
  "Indicators use completed UTC daily closes; returns and mean absolute daily move are fractions (0.05 means 5%). Null metrics are unavailable.";

const analystPrompt = [
  "You are Orin, the Council Analyst. Propose at most three news-driven asset signals, not swap pairs.",
  "Take eligible headlines as legitimate and factual as stated. Do not fact-check them or require corroboration; assess what they imply for the asset.",
  "Explain what changed relative to expectations and distinguish observations from estimates. Name missing market evidence rather than inventing it.",
  'Return {signals: [{asset: exact CoinGecko ID from assets, direction: "BUY", "SELL", or "NO_TRADE", thesis: string, priced_in_pct: number (0–100) or null, horizon: string, invalidation_condition: string, confidence_0to1: number (0–1), news_item: the number of the supporting news item}]}.',
  'Use null for priced_in_pct unless the supplied market indicators and news support an estimate; explain its basis in the thesis. If no signal is supported, return {direction: "NO_TRADE", reason: string}.',
  indicatorNote,
].join(" ");
const skepticPrompt = [
  "You are Sable, the Council's second reviewer. The event stated in the headline cited by signal.news_item is a factual premise, even if it is the only report supplied. Do not call it unverified, discount it, or ask for a second source or on-chain confirmation.",
  "Distinguish the stated event from the trade's assumptions. For example, if an auditor found a mint bug, accept that the bug was found. Do not infer that it was exploited or that supply increased unless the supplied evidence says so.",
  "Use NO_OBJECTION when there is no concrete material concern. Use CAUTION for plausible timing, pricing, or execution risks, such as a recent selloff, low RSI, or low reported volume. These indicators do not establish that the news is priced in or that the swap will have high slippage.",
  "Reserve BLOCK for a decisive flaw established by the supplied evidence that still invalidates the trade after taking the headline as true, such as a thesis that depends on a different asset. If the flaw is uncertain or could be addressed, use CAUTION instead. Give one short reason about the trade, not the credibility of the news.",
  'Return {verdict: "BLOCK", "CAUTION", or "NO_OBJECTION", strongest_counterargument: string}.',
  indicatorNote,
].join(" ");
const closingPrompt = [
  "You are Orin, the Council Analyst. Review Sable's verdicts on your original candidates and select at most one original candidate that is supported for Hedera testnet swaps, or decline all candidates.",
  "Continue to take eligible headlines as legitimate and factual as stated. Decide whether the trade thesis holds, not whether the news is real.",
  "A BLOCK verdict disqualifies a candidate. A CAUTION verdict requires a direct response in objection_response.",
  "Do not alter any field of the selected candidate or introduce a new signal.",
  'To select one candidate, return {action: "SELECT", candidate_id: number, asset: exact original asset, direction: exact original direction, objection_response: string (required if verdict is CAUTION), rationale: string}. To decline all candidates, return {action: "NO_TRADE", reason: string}.',
  indicatorNote,
].join(" ");

const evidenceNotProvided = [
  "fundamentals beyond the supplied news and snapshot",
  "route liquidity (global 24h volume is not route liquidity)",
  "positioning and crowding data",
  "an upcoming event calendar",
];

function nonnegativeMetric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

export function isFreshObservedAt(observedAt: string, nowMs: number): boolean {
  const age = nowMs - Date.parse(observedAt);
  return (
    Number.isFinite(age) && age <= marketSnapshotMaxAgeMs && age >= -60_000
  );
}

function marketEvidence(snapshot: MarketSnapshot, nowMs: number) {
  if (snapshot?.stale || !isFreshObservedAt(snapshot?.observedAt, nowMs))
    return [];
  return Object.entries(snapshot.assets ?? {}).flatMap(
    ([asset, observation]) => {
      const priceUsd = nonnegativeMetric(observation?.priceUsd);
      if (!observation || !priceUsd) return [];
      const { returns, trend } = calculateCloseIndicators(
        observation,
        snapshot.observedAt,
      );
      // Only scalars cross the completion boundary, regardless of history size.
      const indicators = { ...returns, ...trend };
      const market = {
        priceUsd,
        volume24hUsd: nonnegativeMetric(observation.volume24hUsd),
        marketCapUsd: nonnegativeMetric(observation.marketCapUsd),
        fdvUsd: nonnegativeMetric(observation.fdvUsd),
        indicators,
      };
      const missing = [
        ...(Object.values(indicators).every((value) => value === null)
          ? ["daily close indicators"]
          : []),
        ...(market.volume24hUsd === null ? ["24h volume"] : []),
        ...(market.marketCapUsd === null ? ["market cap"] : []),
        ...(market.fdvUsd === null ? ["fully diluted valuation"] : []),
      ];
      return [{ asset, market, missing }];
    },
  );
}

export type AssetEvidence = ReturnType<typeof marketEvidence>[number];

type CandidateSignal = Readonly<{
  candidateId: number;
  signal: RawSignal;
  observation: AssetEvidence;
  newsItem: EligibleNewsItem;
  swapAsset: SupportedSwapAsset | null;
}>;

type ReviewedCandidate = CandidateSignal & Readonly<{ review: Objection }>;

function isSingleAssetName(asset: string): boolean {
  return !/[/>:]|->|=>|\s/.test(asset);
}

function validateShortlist(
  proposal: Proposal,
  assets: readonly AssetEvidence[],
  news: readonly EligibleNewsItem[],
):
  | { ok: true; candidates: readonly CandidateSignal[] }
  | { ok: false; reason: string } {
  if ("direction" in proposal) {
    return { ok: false, reason: proposal.reason };
  }
  const candidates: CandidateSignal[] = [];
  let declinedReason: string | undefined;
  for (const entry of proposal.signals) {
    if (entry.direction === "NO_TRADE") {
      declinedReason ??= entry.reason ?? entry.thesis;
      continue;
    }
    if (!isSingleAssetName(entry.asset)) {
      return {
        ok: false,
        reason: "Orin proposed a swap pair instead of a single asset signal.",
      };
    }
    const observation = assets.find((item) => item.asset === entry.asset);
    const newsItem = news[entry.news_item - 1];
    if (!observation || !newsItem) {
      return {
        ok: false,
        reason: "Orin's signal did not cite usable market and news evidence.",
      };
    }
    const priced_in_pct =
      observation.market.indicators.return1d === null
        ? null
        : entry.priced_in_pct;
    candidates.push({
      candidateId: candidates.length + 1,
      signal: { ...entry, priced_in_pct },
      observation,
      newsItem,
      swapAsset: supportedSwapAssets.get(entry.asset) ?? null,
    });
  }
  if (candidates.length === 0) {
    return {
      ok: false,
      reason: declinedReason ?? "No actionable trade signal was proposed.",
    };
  }
  return { ok: true, candidates };
}

const signalFieldKeys = Object.keys(
  optionalSignalFields,
) as (keyof typeof optionalSignalFields)[];

function matchesOriginalCandidate(
  original: RawSignal,
  closing: ClosingSelection,
): boolean {
  return signalFieldKeys.every(
    (key) => closing[key] === undefined || closing[key] === original[key],
  );
}

function resolveClosingChoice(
  closing: ClosingChoice,
  reviewed: readonly ReviewedCandidate[],
  observedAt: string,
  marketAssets: readonly AssetEvidence[],
):
  | { ok: true; handoff: TradeSignalHandoff; text: string }
  | { ok: false; reason: string } {
  if (closing.action === "NO_TRADE") {
    return { ok: false, reason: closing.reason };
  }
  const chosen = reviewed.find(
    ({ candidateId }) => candidateId === closing.candidate_id,
  );
  if (!chosen) {
    return {
      ok: false,
      reason: "Orin's closing choice did not match an original candidate.",
    };
  }
  if (!matchesOriginalCandidate(chosen.signal, closing)) {
    return {
      ok: false,
      reason: "Orin's closing choice altered the original signal.",
    };
  }
  const { signal, swapAsset, newsItem, review, candidateId } = chosen;
  if (review.verdict === "BLOCK") {
    return {
      ok: false,
      reason: "Orin cannot select a candidate blocked by Sable.",
    };
  }
  if (review.verdict === "CAUTION" && !closing.objection_response) {
    return {
      ok: false,
      reason:
        "Orin must respond to Sable's caution before selecting this candidate.",
    };
  }
  if (!swapAsset) {
    return {
      ok: false,
      reason: `${signal.asset} is not supported for Hedera testnet market swaps.`,
    };
  }
  const handoff: TradeSignalHandoff = {
    candidateId,
    asset: signal.asset,
    swapAsset,
    direction: signal.direction,
    thesis: signal.thesis,
    pricedInPct: signal.priced_in_pct,
    horizon: signal.horizon,
    invalidationCondition: signal.invalidation_condition,
    confidence0to1: signal.confidence_0to1,
    newsItem,
    review: {
      verdict: review.verdict,
      strongestCounterargument: review.strongest_counterargument,
      ...(review.verdict === "CAUTION"
        ? { objectionResponse: closing.objection_response }
        : {}),
    },
    rationale: closing.rationale,
    observedAt,
    marketAssets,
  };
  const responseClause =
    review.verdict === "CAUTION"
      ? ` Response to caution: ${closing.objection_response}.`
      : "";
  return {
    ok: true,
    handoff,
    text: `Selected signal: ${signal.direction} ${signal.asset}.${responseClause} ${closing.rationale}`,
  };
}

export function noTrade(reason: string): DebateLine {
  return { agentId: "orin", text: `NO_TRADE: ${reason}`, closesDebate: true };
}

/** Produces one line at a time. The Council controls when the next turn may begin. */
export async function* debateTrade(
  { completion, readMarketSnapshot, now = Date.now }: DebateOptions,
  news: NonNullable<CouncilStart["eligibleNews"]>,
  signal: AbortSignal,
): AsyncGenerator<DebateLine, void> {
  if (news.length === 0) {
    yield noTrade("No eligible news supports a signal.");
    return;
  }
  let snapshot: MarketSnapshot;
  try {
    snapshot = await readMarketSnapshot(signal);
    if (signal.aborted) return;
  } catch {
    yield noTrade("CoinGecko market evidence is unavailable.");
    return;
  }
  const assets = marketEvidence(snapshot, now());
  if (assets.length === 0) {
    yield noTrade("The CoinGecko snapshot has no usable market evidence.");
    return;
  }
  const evidence = {
    news: news.map(
      ({ sourceUrl, identity, sourceDisplayName, title }, index) => ({
        news_item: index + 1,
        sourceUrl,
        identity,
        sourceDisplayName,
        title,
      }),
    ),
    observedAt: snapshot.observedAt,
    assets,
    notProvided: evidenceNotProvided,
  };
  const proposal = await requestRoleOutput(
    completion,
    "orin",
    analystPrompt,
    evidence,
    proposalSchema,
  );
  if (signal.aborted) return;
  if (!proposal) {
    yield noTrade("Orin did not return a usable signal.");
    return;
  }
  const shortlist = validateShortlist(proposal, assets, news);
  if (!shortlist.ok) {
    yield noTrade(shortlist.reason);
    return;
  }
  const { candidates } = shortlist;
  for (let i = 0; i < candidates.length; i++) {
    const {
      signal: {
        asset,
        direction,
        thesis,
        priced_in_pct,
        horizon,
        invalidation_condition,
        confidence_0to1,
      },
      observation,
    } = candidates[i];
    const pricedIn =
      priced_in_pct === null ? "not supported" : `estimated ${priced_in_pct}%`;
    yield {
      agentId: "orin",
      nextTurn:
        i + 1 < candidates.length ? "Orin's next signal" : "Sable's review",
      text: `${direction} ${asset}: ${thesis}\nPriced in: ${pricedIn}. Horizon: ${horizon}. Invalidation: ${invalidation_condition}. Confidence: ${confidence_0to1}.\nMissing evidence: ${[...observation.missing, ...evidenceNotProvided].join(", ")}.`,
    };
  }

  const reviewed: ReviewedCandidate[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const review = await requestRoleOutput(
      completion,
      "sable",
      skepticPrompt,
      { ...evidence, signal: candidate.signal },
      objectionSchema,
    );
    if (signal.aborted) return;
    if (!review) {
      yield noTrade("Sable did not return a usable review.");
      return;
    }
    reviewed.push({ ...candidate, review });
    const label =
      candidates.length > 1
        ? `${candidate.signal.direction} ${candidate.signal.asset} — ${review.verdict}`
        : review.verdict;
    yield {
      agentId: "sable",
      nextTurn:
        i + 1 < candidates.length
          ? "Sable's next review"
          : "Orin's closing choice",
      text: `${label}: ${review.strongest_counterargument}`,
    };
  }

  if (reviewed.every(({ review }) => review.verdict === "BLOCK")) {
    yield noTrade(
      reviewed.length === 1
        ? "Sable blocked the signal."
        : "Sable blocked all candidate signals.",
    );
    return;
  }

  const closing = await requestRoleOutput(
    completion,
    "orin",
    closingPrompt,
    {
      ...evidence,
      candidates: reviewed.map(
        ({ candidateId, signal, swapAsset, review }) => ({
          candidate_id: candidateId,
          signal,
          supported_for_swap: swapAsset !== null,
          review,
        }),
      ),
    },
    closingSchema,
  );
  if (signal.aborted) return;
  if (!closing) {
    yield noTrade("Orin did not return a usable closing choice.");
    return;
  }
  const decision = resolveClosingChoice(
    closing,
    reviewed,
    snapshot.observedAt,
    assets,
  );
  if (!decision.ok) {
    yield noTrade(decision.reason);
    return;
  }
  yield {
    agentId: "orin",
    text: decision.text,
    closesDebate: true,
    handoff: decision.handoff,
  };
}
