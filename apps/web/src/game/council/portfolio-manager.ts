import * as t from "@sinclair/typebox";
import {
  createSaucerSwap,
  isNumericTestnetAccountId,
  type SwapQuote,
  type SwapRequest,
} from "@swarmex/saucerswap";
import {
  balanceUnits,
  type TestnetBalances,
} from "../../wallet/testnet-balances";
import type { ChatCompletion } from "../completion/chat-completion";
import { requestRoleOutput } from "./role-completion";
import {
  isFreshObservedAt,
  type SupportedSwapAsset,
  type TradeSignalHandoff,
} from "./trade-debate";

const { supportedAssets } = createSaucerSwap({ network: "testnet" });
type SupportedAsset = (typeof supportedAssets)[number];

const supportedBySymbol = new Map<string, SupportedAsset>(
  supportedAssets.map((asset) => [asset.symbol, asset]),
);
const supportedTokenIds = new Set<string>(
  supportedAssets.filter(({ native }) => !native).map(({ id }) => id),
);
const maxHederaAmount = (1n << 63n) - 1n;

export type SelectedWallet = Readonly<{
  current: () => { accountId: string };
  subscribe: (listener: () => void) => () => void;
}>;

export type PortfolioManagerOptions = Readonly<{
  completion: ChatCompletion;
  selectedWallet: SelectedWallet;
  readWalletBalances: (
    accountId: string,
    signal: AbortSignal,
  ) => Promise<TestnetBalances>;
  quoteSwap: (request: SwapRequest, signal: AbortSignal) => Promise<SwapQuote>;
  now?: () => number;
}>;

export type PortfolioRecommendation = Readonly<{
  signal: TradeSignalHandoff;
  action: "BUY" | "SELL";
  tickerFrom: SupportedSwapAsset;
  tickerTo: SupportedSwapAsset;
  amount: string;
  inputAmountUnits: bigint;
  inputBalanceUnits: bigint;
  quote: SwapQuote & { mode: "exact-in" };
  rationale: string;
}>;

export type PortfolioLine = Readonly<{
  agentId: "tess";
  text: string;
  recommendation?: PortfolioRecommendation;
}>;

const nonBlank = t.String({ pattern: "\\S" });
const proposalSchema = t.Union([
  t.Object(
    {
      action: t.Union([t.Literal("BUY"), t.Literal("SELL")]),
      tickerFrom: nonBlank,
      tickerTo: nonBlank,
      amount: nonBlank,
      rationale: nonBlank,
    },
    { additionalProperties: false },
  ),
  t.Object(
    {
      action: t.Literal("NO_TRADE"),
      reason: nonBlank,
    },
    { additionalProperties: false },
  ),
]);

const decisionSchema = t.Union([
  t.Object(
    {
      action: t.Literal("RECOMMEND"),
      rationale: nonBlank,
    },
    { additionalProperties: false },
  ),
  t.Object(
    {
      action: t.Literal("NO_TRADE"),
      reason: nonBlank,
    },
    { additionalProperties: false },
  ),
]);

const proposalPrompt = [
  "You are Tess, the Council Portfolio Manager.",
  "Evaluate the surviving trade signal against the selected wallet's supported testnet holdings (HBAR, WHBAR, SAUCE, USDC) and market prices.",
  "Do not alter the signal's asset or direction. For BUY, tickerTo must be signal.swapAsset; for SELL, tickerFrom must be signal.swapAsset.",
  "Choose the counterpart token from HBAR, WHBAR, SAUCE, or USDC with a distinct underlying asset (HBAR and WHBAR share the same underlying asset).",
  "Choose a positive decimal input amount strictly below the wallet's balance of tickerFrom, within tickerFrom's decimal precision.",
  'Return {action: "BUY" | "SELL", tickerFrom: string, tickerTo: string, amount: string, rationale: string} or {action: "NO_TRADE", reason: string}.',
].join(" ");

const quoteReviewPrompt = [
  "You are Tess, the Council Portfolio Manager.",
  "Review the live market swap quote for your proposed trade. Recommend it only if execution quality and portfolio fit are acceptable.",
  'Return {action: "RECOMMEND", rationale: string} or {action: "NO_TRADE", reason: string}.',
].join(" ");

export function tessNoTrade(reason: string): PortfolioLine {
  return { agentId: "tess", text: `NO_TRADE: ${reason}` };
}

function formatExactUnits(units: bigint, decimals: number): string {
  if (decimals === 0) return units.toString();
  const padded = units.toString().padStart(decimals + 1, "0");
  const split = padded.length - decimals;
  const fraction = padded.slice(split).replace(/0+$/, "");
  return fraction
    ? `${padded.slice(0, split)}.${fraction}`
    : padded.slice(0, split);
}

function parseTokenUnits(amount: string, decimals: number): bigint | null {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(amount)) return null;
  const [whole = "0", fraction = ""] = amount.split(".");
  if (fraction.length > decimals) return null;
  const units = BigInt(`${whole}${fraction.padEnd(decimals, "0")}`);
  if (units <= 0n || units > maxHederaAmount) return null;
  return units;
}

function extractSupportedBalances(
  balances: TestnetBalances,
): Map<SupportedSwapAsset, bigint> | null {
  try {
    if (!balances || !Array.isArray(balances.tokens)) return null;
    const tinybars = balanceUnits(balances.tinybars);
    const tokenBalances = new Map<string, bigint>();
    for (const token of balances.tokens) {
      if (
        typeof token?.token_id !== "string" ||
        !supportedTokenIds.has(token.token_id)
      ) {
        continue;
      }
      if (tokenBalances.has(token.token_id)) return null;
      tokenBalances.set(token.token_id, balanceUnits(token.balance));
    }
    const result = new Map<SupportedSwapAsset, bigint>();
    for (const asset of supportedAssets) {
      result.set(
        asset.symbol,
        asset.native ? tinybars : (tokenBalances.get(asset.id) ?? 0n),
      );
    }
    return result;
  } catch {
    return null;
  }
}

function validateMarketFreshness(
  handoff: TradeSignalHandoff,
  nowMs: number,
): boolean {
  if (!isFreshObservedAt(handoff.observedAt, nowMs)) {
    return false;
  }
  const observation = handoff.marketAssets.find(
    ({ asset }) => asset === handoff.asset,
  );
  return (
    observation !== undefined &&
    Number.isFinite(observation.market.priceUsd) &&
    observation.market.priceUsd > 0
  );
}

function validateProposal(
  proposal: Extract<t.Static<typeof proposalSchema>, { tickerFrom: string }>,
  handoff: TradeSignalHandoff,
  balances: Map<SupportedSwapAsset, bigint>,
):
  | {
      ok: true;
      fromAsset: SupportedAsset;
      toAsset: SupportedAsset;
      amount: string;
      amountUnits: bigint;
      balanceUnits: bigint;
    }
  | { ok: false; reason: string } {
  if (proposal.action !== handoff.direction) {
    return {
      ok: false,
      reason: `Tess cannot change the signal direction from ${handoff.direction}.`,
    };
  }
  const fromAsset = supportedBySymbol.get(proposal.tickerFrom);
  const toAsset = supportedBySymbol.get(proposal.tickerTo);
  if (!fromAsset || !toAsset) {
    return {
      ok: false,
      reason:
        "Swap pair must use supported Hedera testnet assets (HBAR, WHBAR, SAUCE, USDC) only.",
    };
  }
  if (handoff.direction === "BUY" && toAsset.symbol !== handoff.swapAsset) {
    return {
      ok: false,
      reason: `BUY ${handoff.swapAsset} must place ${handoff.swapAsset} on the output side.`,
    };
  }
  if (handoff.direction === "SELL" && fromAsset.symbol !== handoff.swapAsset) {
    return {
      ok: false,
      reason: `SELL ${handoff.swapAsset} must place ${handoff.swapAsset} on the input side.`,
    };
  }
  if (fromAsset.id === toAsset.id) {
    return {
      ok: false,
      reason: "Input and output tokens must represent distinct assets.",
    };
  }
  const amountUnits = parseTokenUnits(proposal.amount, fromAsset.decimals);
  if (amountUnits === null) {
    return {
      ok: false,
      reason: `Input amount must be a positive decimal within ${fromAsset.symbol}'s ${fromAsset.decimals}-decimal precision.`,
    };
  }
  const balance = balances.get(fromAsset.symbol) ?? 0n;
  if (amountUnits >= balance) {
    return {
      ok: false,
      reason: `Input amount must be strictly below the wallet's ${fromAsset.symbol} balance.`,
    };
  }
  return {
    ok: true,
    fromAsset,
    toAsset,
    amount: formatExactUnits(amountUnits, fromAsset.decimals),
    amountUnits,
    balanceUnits: balance,
  };
}

function isUsableLiveQuote(
  quote: SwapQuote | undefined,
  fromAsset: SupportedAsset,
  toAsset: SupportedAsset,
  expectedAmountUnits: bigint,
  nowMs: number,
): quote is SwapQuote & { mode: "exact-in" } {
  if (!quote || typeof quote !== "object") return false;
  if (quote.mode !== "exact-in") return false;
  if (quote.from !== fromAsset.symbol || quote.to !== toAsset.symbol) {
    return false;
  }
  const amountInUnits = parseTokenUnits(quote.amountIn, fromAsset.decimals);
  if (amountInUnits !== expectedAmountUnits) return false;
  const amountOutUnits = parseTokenUnits(quote.amountOut, toAsset.decimals);
  const minOutUnits = parseTokenUnits(quote.minAmountOut, toAsset.decimals);
  if (
    amountOutUnits === null ||
    minOutUnits === null ||
    minOutUnits > amountOutUnits
  ) {
    return false;
  }
  if (
    !Array.isArray(quote.route) ||
    quote.route.length < 2 ||
    quote.route[0] !== fromAsset.symbol ||
    quote.route[quote.route.length - 1] !== toAsset.symbol ||
    !quote.route.every((symbol) => supportedBySymbol.has(symbol))
  ) {
    return false;
  }
  const expiresAtMs = Date.parse(quote.expiresAt);
  return (
    typeof quote.expiresAt === "string" &&
    Number.isFinite(expiresAtMs) &&
    expiresAtMs > nowMs
  );
}

function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

export async function recommendTrade(
  {
    completion,
    selectedWallet,
    readWalletBalances,
    quoteSwap,
    now = Date.now,
  }: PortfolioManagerOptions,
  handoff: TradeSignalHandoff,
  signal: AbortSignal,
): Promise<PortfolioLine> {
  if (signal.aborted) {
    return tessNoTrade("Tess's portfolio review was cancelled.");
  }
  if (!validateMarketFreshness(handoff, now())) {
    return tessNoTrade("Market data is unavailable or stale.");
  }
  const accountId = selectedWallet.current().accountId.trim();
  if (!accountId || !isNumericTestnetAccountId(accountId)) {
    return tessNoTrade(
      "Balances cannot be read because no valid Hedera testnet wallet is selected.",
    );
  }

  const stageCancel = new AbortController();
  let walletChanged = false;
  const onParentAbort = () => stageCancel.abort(signal.reason);
  signal.addEventListener("abort", onParentAbort, { once: true });
  const stopWalletWatch = selectedWallet.subscribe(() => {
    if (selectedWallet.current().accountId.trim() !== accountId) {
      walletChanged = true;
      stageCancel.abort(new Error("wallet-changed"));
    }
  });
  const abortedLine = (): PortfolioLine | undefined =>
    walletChanged
      ? tessNoTrade(
          "The selected wallet changed during Tess's portfolio review.",
        )
      : signal.aborted
        ? tessNoTrade("Tess's portfolio review was cancelled.")
        : undefined;

  try {
    let rawBalances: TestnetBalances;
    try {
      rawBalances = await raceAbort(
        readWalletBalances(accountId, stageCancel.signal),
        stageCancel.signal,
      );
    } catch {
      return (
        abortedLine() ??
        tessNoTrade("Selected wallet balances could not be read.")
      );
    }
    const cancelledAfterBalances = abortedLine();
    if (cancelledAfterBalances) return cancelledAfterBalances;

    const balances = extractSupportedBalances(rawBalances);
    if (!balances) {
      return tessNoTrade("Selected wallet balances could not be read.");
    }

    const signalAsset = supportedBySymbol.get(handoff.swapAsset);
    if (!signalAsset) {
      return tessNoTrade(
        `${handoff.swapAsset} is not supported for Hedera testnet market swaps.`,
      );
    }

    if (handoff.direction === "SELL") {
      const sellBalance = balances.get(signalAsset.symbol) ?? 0n;
      if (sellBalance <= 1n) {
        return tessNoTrade(
          `The selected wallet holds insufficient ${signalAsset.symbol} to sell strictly below its balance.`,
        );
      }
    } else {
      const hasCounterpart = supportedAssets.some(
        (asset) =>
          asset.id !== signalAsset.id &&
          (balances.get(asset.symbol) ?? 0n) > 1n,
      );
      if (!hasCounterpart) {
        return tessNoTrade(
          `The selected wallet holds no eligible counterpart balance to buy ${signalAsset.symbol}.`,
        );
      }
    }

    const signalSummary = {
      asset: handoff.asset,
      swapAsset: handoff.swapAsset,
      direction: handoff.direction,
      thesis: handoff.thesis,
      pricedInPct: handoff.pricedInPct,
      horizon: handoff.horizon,
      invalidationCondition: handoff.invalidationCondition,
      confidence0to1: handoff.confidence0to1,
      review: handoff.review,
      rationale: handoff.rationale,
      news: {
        sourceDisplayName: handoff.newsItem.sourceDisplayName,
        title: handoff.newsItem.title,
        identity: handoff.newsItem.identity,
      },
    };
    const holdings = supportedAssets.map((asset) => {
      const units = balances.get(asset.symbol) ?? 0n;
      return {
        symbol: asset.symbol,
        decimals: asset.decimals,
        native: asset.native,
        ...(asset.native ? {} : { tokenId: asset.id }),
        balance: formatExactUnits(units, asset.decimals),
        balanceSmallestUnits: units.toString(),
      };
    });
    const market = {
      observedAt: handoff.observedAt,
      assets: handoff.marketAssets,
    };

    const proposal = await raceAbort(
      requestRoleOutput(
        completion,
        "tess",
        proposalPrompt,
        { signal: signalSummary, holdings, market },
        proposalSchema,
      ),
      stageCancel.signal,
    ).catch(() => undefined);

    const cancelledAfterProposal = abortedLine();
    if (cancelledAfterProposal) return cancelledAfterProposal;
    if (!proposal) {
      return tessNoTrade("Tess did not return a usable swap proposal.");
    }
    if (proposal.action === "NO_TRADE") {
      return tessNoTrade(proposal.reason);
    }

    const validated = validateProposal(proposal, handoff, balances);
    if (!validated.ok) {
      return tessNoTrade(validated.reason);
    }

    let quote: SwapQuote;
    try {
      quote = await raceAbort(
        quoteSwap(
          {
            from: validated.fromAsset.symbol,
            to: validated.toAsset.symbol,
            amount: validated.amount,
            mode: "exact-in",
          },
          stageCancel.signal,
        ),
        stageCancel.signal,
      );
    } catch {
      return (
        abortedLine() ??
        tessNoTrade("Could not obtain a live market swap quote.")
      );
    }

    const cancelledAfterQuote = abortedLine();
    if (cancelledAfterQuote) return cancelledAfterQuote;
    if (
      !isUsableLiveQuote(
        quote,
        validated.fromAsset,
        validated.toAsset,
        validated.amountUnits,
        now(),
      )
    ) {
      return tessNoTrade(
        "No usable live quote matched the requested pair and input amount.",
      );
    }

    const decision = await raceAbort(
      requestRoleOutput(
        completion,
        "tess",
        quoteReviewPrompt,
        {
          signal: signalSummary,
          proposal: {
            action: proposal.action,
            tickerFrom: validated.fromAsset.symbol,
            tickerTo: validated.toAsset.symbol,
            amount: validated.amount,
            rationale: proposal.rationale,
          },
          quote,
          market,
        },
        decisionSchema,
      ),
      stageCancel.signal,
    ).catch(() => undefined);

    const cancelledAfterDecision = abortedLine();
    if (cancelledAfterDecision) return cancelledAfterDecision;
    if (!decision) {
      return tessNoTrade("Tess did not return a usable quote decision.");
    }
    if (decision.action === "NO_TRADE") {
      return tessNoTrade(decision.reason);
    }
    if (!validateMarketFreshness(handoff, now())) {
      return tessNoTrade("Market data is unavailable or stale.");
    }
    if (Date.parse(quote.expiresAt) <= now()) {
      return tessNoTrade(
        "The swap quote expired before Tess finalized the recommendation.",
      );
    }

    const recommendation: PortfolioRecommendation = {
      signal: handoff,
      action: proposal.action,
      tickerFrom: validated.fromAsset.symbol,
      tickerTo: validated.toAsset.symbol,
      amount: quote.amountIn,
      inputAmountUnits: validated.amountUnits,
      inputBalanceUnits: validated.balanceUnits,
      quote,
      rationale: decision.rationale,
    };

    return {
      agentId: "tess",
      text: `${recommendation.action} ${quote.from} -> ${quote.to}: Input ${quote.amountIn} ${quote.from} (est. ${quote.amountOut} ${quote.to}, min ${quote.minAmountOut} ${quote.to}). ${decision.rationale} Quote expires at ${quote.expiresAt}.`,
      recommendation,
    };
  } finally {
    signal.removeEventListener("abort", onParentAbort);
    stopWalletWatch();
    stageCancel.abort();
  }
}
