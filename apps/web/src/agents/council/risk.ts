import type { Analyst, Proposal, Scout, Skeptic } from "./contracts";

export type Quote = Readonly<{
  ticker: string;
  bid: number;
  ask: number;
  observedAt: number;
  quantityStep: number;
}>;

export type Position = Readonly<{
  ticker: string;
  quantity: number;
  mark: number;
}>;

export type CouncilContext = Readonly<{
  watchlist: readonly string[];
  newsStatus: "CONFIRMED" | "UNCONFIRMED" | "FALSE";
  publishedAt: number | null;
  market: unknown;
  account: null | Readonly<{
    observedAt: number;
    equity: number;
    dayStartEquity: number;
    positions: readonly Position[];
    pending: readonly Readonly<{ ticker: string; notional: number }>[];
    apiHealthy: boolean;
    positionsMatch: boolean;
    cash?: number;
  }>;
  costs?: Readonly<{ feeBps: number; slippageBps: number }>;
  quotes: readonly Quote[];
}>;

export const startingLimits = {
  riskPerTrade: 0.005,
  dailyLoss: 0.02,
  tickerExposure: 0.1,
  totalExposure: 0.5,
  maxSignalAgeMs: 60 * 60_000,
  maxSnapshotAgeMs: 60_000,
  maxSpreadFraction: 0.005,
  maxHoldMs: 7 * 86_400_000,
} as const;

export type PaperOrder = Readonly<{
  id: string;
  signalId: string;
  type: "LIMIT";
  action: Exclude<Proposal["action"], "NO_TRADE">;
  ticker: string;
  quantity: number;
  limit: number;
  stopLoss: number | null;
  takeProfit: number | null;
  maxHoldMs: number;
  createdAt: number;
}>;

export type RiskDecision =
  | Readonly<{ allowed: false; reason: string }>
  | Readonly<{ allowed: true; order: PaperOrder }>;

export type RiskInput = Readonly<{
  signalId: string;
  receivedAt: number;
  now: number;
  halted: boolean;
  duplicate: boolean;
  context: CouncilContext;
  scout: Scout;
  analyst: Analyst;
  skeptic: Skeptic;
  proposal: Proposal;
}>;

const positive = (value: number) => Number.isFinite(value) && value > 0;
const fresh = (at: number, now: number, maxAge: number) =>
  Number.isFinite(at) && at <= now && now - at <= maxAge;

export function holdingDuration(value: string | null): number {
  const match = /^([1-9]\d*)(h|d)$/.exec(value ?? "");
  return match
    ? Number(match[1]) * (match[2] === "h" ? 3_600_000 : 86_400_000)
    : NaN;
}

/** Pure policy. Model confidence never controls position size or overrides a veto. */
export function evaluateRisk(input: RiskInput): RiskDecision {
  const { context, proposal, now } = input;
  const reject = (reason: string): RiskDecision => ({ allowed: false, reason });
  if (input.halted) return reject("Manual kill switch is on.");
  if (input.duplicate) return reject("Duplicate signal/order.");
  if (proposal.action === "NO_TRADE") return reject(proposal.rationale);
  if (!input.scout.pass) return reject("Scout rejected the news.");
  if (context.newsStatus !== "CONFIRMED")
    return reject("News is not confirmed.");
  if (input.skeptic.verdict === "BLOCK")
    return reject("Skeptic blocked the trade.");
  if (input.analyst.direction === "NO_TRADE")
    return reject("Analyst chose NO_TRADE.");
  if (
    !fresh(input.receivedAt, now, startingLimits.maxSignalAgeMs) ||
    context.publishedAt === null ||
    !fresh(context.publishedAt, now, startingLimits.maxSignalAgeMs)
  )
    return reject("Signal or publication time is missing or stale.");
  const ticker = proposal.ticker;
  if (
    !ticker ||
    !context.watchlist.includes(ticker) ||
    !input.scout.tickers.includes(ticker)
  )
    return reject("Ticker is outside the watchlist or Scout result.");
  const account = context.account;
  if (
    !account ||
    !fresh(account.observedAt, now, startingLimits.maxSnapshotAgeMs)
  )
    return reject("Account snapshot is missing or stale.");
  if (!account.apiHealthy || !account.positionsMatch)
    return reject("API error or position mismatch: halt required.");
  if (!positive(account.equity) || !positive(account.dayStartEquity))
    return reject("Invalid account equity.");
  if (account.equity <= account.dayStartEquity * (1 - startingLimits.dailyLoss))
    return reject("Daily loss limit reached.");
  if (
    account.positions.some(
      (p) => !Number.isFinite(p.quantity) || !positive(p.mark),
    ) ||
    new Set(account.positions.map((p) => p.ticker)).size !==
      account.positions.length ||
    account.pending.some((p) => !Number.isFinite(p.notional) || p.notional < 0)
  )
    return reject("Invalid positions or pending exposure.");
  if (account.pending.some((p) => p.ticker === ticker))
    return reject("An order is already pending for this ticker.");
  const quote = context.quotes.find((q) => q.ticker === ticker);
  if (
    !quote ||
    !fresh(quote.observedAt, now, startingLimits.maxSnapshotAgeMs) ||
    !positive(quote.bid) ||
    !positive(quote.ask) ||
    quote.ask < quote.bid ||
    !positive(quote.quantityStep)
  )
    return reject("Executable quote is missing, invalid or stale.");
  if (
    (quote.ask - quote.bid) / ((quote.ask + quote.bid) / 2) >
    startingLimits.maxSpreadFraction
  )
    return reject("Spread is too wide.");
  const limit = proposal.entry_limit;
  if (limit === null || !positive(limit))
    return reject("A valid limit price is required.");
  const maxHoldMs = holdingDuration(proposal.max_hold);
  if (!positive(maxHoldMs) || maxHoldMs > startingLimits.maxHoldMs)
    return reject("Holding period must be hours to at most seven days.");

  const position = account.positions.find((p) => p.ticker === ticker);
  const closing = proposal.action === "SELL" || proposal.action === "COVER";
  let quantity: number;
  if (closing) {
    if (
      !position ||
      (proposal.action === "SELL"
        ? position.quantity <= 0
        : position.quantity >= 0)
    )
      return reject("No matching position to close.");
    quantity = Math.abs(position.quantity);
  } else {
    const long = proposal.action === "BUY";
    if (position)
      return reject("Close the existing position before opening a new one.");
    if (input.analyst.direction !== (long ? "LONG" : "SHORT"))
      return reject("Proposal contradicts Analyst direction.");
    const stop = proposal.stop_loss;
    const target = proposal.take_profit;
    if (
      stop === null ||
      target === null ||
      !positive(stop) ||
      !positive(target) ||
      (long
        ? !(stop < limit && limit < target)
        : !(target < limit && limit < stop))
    )
      return reject("Invalid stop-loss or take-profit relationship.");
    // Mark exposure conservatively at the larger of the market ask and entry limit.
    const exposurePrice = Math.max(limit, quote.ask);
    const exposures = [
      ...account.positions.map((p) => ({
        ticker: p.ticker,
        notional: Math.abs(p.quantity * p.mark),
      })),
      ...account.pending,
    ];
    const total = exposures.reduce((sum, p) => sum + p.notional, 0);
    const perTicker = exposures
      .filter((p) => p.ticker === ticker)
      .reduce((sum, p) => sum + p.notional, 0);
    const feeRate = (context.costs?.feeBps ?? 0) / 10_000;
    const slipRate = (context.costs?.slippageBps ?? 0) / 10_000;
    if (
      ![feeRate, slipRate].every(
        (v) => Number.isFinite(v) && v >= 0 && v <= 0.01,
      )
    )
      return reject("Invalid execution cost assumptions.");
    const riskPerUnit =
      Math.abs(limit - stop) + (limit + stop) * (feeRate + slipRate);
    quantity = Math.min(
      (account.equity * startingLimits.riskPerTrade) / riskPerUnit,
      (account.equity * startingLimits.tickerExposure - perTicker) /
        exposurePrice,
      (account.equity * startingLimits.totalExposure - total) / exposurePrice,
      long && account.cash !== undefined
        ? account.cash / (limit * (1 + feeRate))
        : Infinity,
    );
  }
  quantity = Math.floor(quantity / quote.quantityStep) * quote.quantityStep;
  if (!positive(quantity) || !Number.isFinite(quantity * limit))
    return reject("No capacity within risk and exposure limits.");
  return {
    allowed: true,
    order: {
      id: JSON.stringify([input.signalId, ticker, proposal.action]),
      signalId: input.signalId,
      type: "LIMIT",
      action: proposal.action,
      ticker,
      quantity,
      limit,
      stopLoss: closing ? null : proposal.stop_loss,
      takeProfit: closing ? null : proposal.take_profit,
      maxHoldMs,
      createdAt: now,
    },
  };
}
