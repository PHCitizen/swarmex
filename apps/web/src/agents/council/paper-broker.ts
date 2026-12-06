import type { CouncilJournal } from "./journal";
import type { CouncilContext, PaperOrder, Quote } from "./risk";
import { startingLimits } from "./risk";

type Holding = {
  ticker: string;
  quantity: number;
  entry: number;
  openedAt: number;
  stopLoss: number | null;
  takeProfit: number | null;
  maxHoldMs: number;
};
export type BrokerEvent = {
  kind: "order" | "fill" | "cancel" | "cost" | "halt" | "resume" | "mark";
  at: number;
  data: Record<string, unknown>;
};
export type PaperBrokerState = {
  version: 1;
  id: string;
  initialEquity: number;
  cash: number;
  feeBps: number;
  slippageBps: number;
  fees: number;
  modelCosts: number;
  day: number;
  dayStartEquity: number;
  dailyHalted: boolean;
  manualHalted: boolean;
  positions: Holding[];
  orders: PaperOrder[];
  completed: string[];
  quotes: Quote[];
  events: BrokerEvent[];
  startedAt: number;
  updatedAt: number;
};
const dayAt = (at: number) => Math.floor(at / 86_400_000);
const validQuote = (q: Quote, now: number) =>
  Number.isFinite(q.observedAt) &&
  q.observedAt <= now &&
  now - q.observedAt <= startingLimits.maxSnapshotAgeMs &&
  Number.isFinite(q.bid) &&
  Number.isFinite(q.ask) &&
  q.bid > 0 &&
  q.ask >= q.bid &&
  Number.isFinite(q.quantityStep) &&
  q.quantityStep > 0;
const equityOf = (s: PaperBrokerState) =>
  s.cash +
  s.positions.reduce((sum, p) => {
    const q = s.quotes.find((quote) => quote.ticker === p.ticker);
    return sum + p.quantity * (q ? (p.quantity > 0 ? q.bid : q.ask) : p.entry);
  }, 0);

const positive = (value: number) => Number.isFinite(value) && value > 0;
const validOrder = (o: PaperOrder) =>
  o &&
  typeof o.id === "string" &&
  !!o.id &&
  typeof o.signalId === "string" &&
  typeof o.ticker === "string" &&
  o.type === "LIMIT" &&
  ["BUY", "SELL", "SHORT", "COVER"].includes(o.action) &&
  positive(o.quantity) &&
  positive(o.limit) &&
  Number.isFinite(o.createdAt) &&
  positive(o.maxHoldMs) &&
  (o.stopLoss === null || positive(o.stopLoss)) &&
  (o.takeProfit === null || positive(o.takeProfit));
function validateState(s: PaperBrokerState): void {
  if (
    !s ||
    s.version !== 1 ||
    !positive(s.initialEquity) ||
    ![s.cash, s.dayStartEquity, s.startedAt, s.updatedAt].every(
      Number.isFinite,
    ) ||
    ![s.fees, s.modelCosts].every((n) => Number.isFinite(n) && n >= 0) ||
    ![s.feeBps, s.slippageBps].every(
      (n) => Number.isFinite(n) && n >= 0 && n <= 100,
    ) ||
    !Number.isInteger(s.day) ||
    typeof s.dailyHalted !== "boolean" ||
    typeof s.manualHalted !== "boolean" ||
    !Array.isArray(s.positions) ||
    s.positions.some(
      (p) =>
        !p ||
        typeof p.ticker !== "string" ||
        !Number.isFinite(p.quantity) ||
        p.quantity === 0 ||
        !positive(p.entry) ||
        !Number.isFinite(p.openedAt) ||
        !positive(p.maxHoldMs) ||
        !(p.stopLoss === null || positive(p.stopLoss)) ||
        !(p.takeProfit === null || positive(p.takeProfit)),
    ) ||
    new Set(s.positions.map((p) => p.ticker)).size !== s.positions.length ||
    !Array.isArray(s.orders) ||
    s.orders.some((o) => !validOrder(o)) ||
    new Set(s.orders.map((o) => o.ticker)).size !== s.orders.length ||
    !Array.isArray(s.completed) ||
    s.completed.some((id) => typeof id !== "string") ||
    s.orders.some((o) => s.completed.includes(o.id)) ||
    !Array.isArray(s.quotes) ||
    s.quotes.some(
      (q) =>
        !q ||
        typeof q.ticker !== "string" ||
        !Number.isFinite(q.observedAt) ||
        !positive(q.bid) ||
        !positive(q.ask) ||
        q.ask < q.bid ||
        !positive(q.quantityStep),
    ) ||
    !Array.isArray(s.events) ||
    s.events.some(
      (event) =>
        !event || !Number.isFinite(event.at) || typeof event.kind !== "string",
    )
  )
    throw new Error("Paper account is invalid; reconciliation required.");
}

/**
 * Event-sourced paper account. A complete transaction is durably appended before
 * in-memory state changes. No broker credentials or model hooks exist here.
 */
export class PaperBroker {
  #state: PaperBrokerState;
  constructor(
    private readonly journal: CouncilJournal,
    private readonly now: () => number = Date.now,
    id = "council",
    initialEquity = 10_000,
  ) {
    const history = journal.entries();
    const saved = history
      .filter(
        (entry) =>
          entry.kind === "broker" &&
          (entry.data as { state?: PaperBrokerState })?.state?.id === id,
      )
      .at(-1);
    if (saved) {
      const state = (saved.data as { state: PaperBrokerState }).state;
      validateState(state);
      this.#state = structuredClone(state);
    } else {
      const at = now();
      this.#state = {
        version: 1,
        id,
        initialEquity,
        cash: initialEquity,
        feeBps: 10,
        slippageBps: 5,
        fees: 0,
        modelCosts: 0,
        day: dayAt(at),
        dayStartEquity: initialEquity,
        dailyHalted: false,
        manualHalted:
          id === "council" &&
          history.some(
            (entry) =>
              entry.kind === "halt" ||
              entry.kind === "error" ||
              entry.kind === "order",
          ),
        positions: [],
        orders: [],
        completed: [],
        quotes: [],
        events: [],
        startedAt: at,
        updatedAt: at,
      };
      this.#commit(structuredClone(this.#state));
    }
  }

  current(): PaperBrokerState {
    return structuredClone(this.#state);
  }
  orders(): readonly PaperOrder[] {
    return structuredClone(this.#state.orders);
  }
  equity(): number {
    return equityOf(this.#state);
  }

  account(): NonNullable<CouncilContext["account"]> {
    const s = this.#state;
    return {
      observedAt: this.now(),
      equity: equityOf(s),
      dayStartEquity: s.dayStartEquity,
      positions: s.positions.map((p) => ({
        ticker: p.ticker,
        quantity: p.quantity,
        mark:
          s.quotes.find((q) => q.ticker === p.ticker)?.[
            p.quantity > 0 ? "bid" : "ask"
          ] ?? p.entry,
      })),
      pending: s.orders.map((o) => ({
        ticker: o.ticker,
        notional: o.quantity * o.limit,
      })),
      apiHealthy: true,
      cash: s.cash,
      positionsMatch: s.positions.every((p) => {
        const q = s.quotes.find((q) => q.ticker === p.ticker);
        return q && validQuote(q, this.now());
      }),
    };
  }

  configureCosts(feeBps: number, slippageBps: number): void {
    if (
      ![feeBps, slippageBps].every(
        (value) => Number.isFinite(value) && value >= 0 && value <= 100,
      )
    )
      throw new Error("Costs must be between zero and 100 basis points.");
    if (this.#state.orders.length || this.#state.positions.length)
      throw new Error(
        "Cannot change execution assumptions with open exposure.",
      );
    const s = this.current();
    s.feeBps = feeBps;
    s.slippageBps = slippageBps;
    s.events = [
      {
        kind: "cost",
        at: this.now(),
        data: { feeBps, slippageBps, assumptionsOnly: true },
      },
    ];
    this.#commit(s);
  }

  chargeModel(cost: number): void {
    if (!Number.isFinite(cost) || cost < 0)
      throw new Error("Invalid model cost.");
    if (cost === 0) return;
    const s = this.current();
    s.cash -= cost;
    s.modelCosts += cost;
    s.events = [{ kind: "cost", at: this.now(), data: { modelCost: cost } }];
    this.#dailyLimit(s);
    this.#commit(s);
  }

  submit(order: PaperOrder): void {
    const s = this.current();
    if (s.manualHalted || s.dailyHalted)
      throw new Error("Paper broker is halted.");
    if (
      s.completed.includes(order.id) ||
      s.orders.some((o) => o.id === order.id || o.ticker === order.ticker)
    )
      throw new Error("Duplicate paper order.");
    if (
      order.type !== "LIMIT" ||
      !["BUY", "SELL", "SHORT", "COVER"].includes(order.action) ||
      !Number.isFinite(order.quantity) ||
      order.quantity <= 0 ||
      !Number.isFinite(order.limit) ||
      order.limit <= 0 ||
      order.createdAt > this.now() ||
      this.now() - order.createdAt > startingLimits.maxSignalAgeMs
    )
      throw new Error("Invalid paper limit order.");
    const position = s.positions.find((p) => p.ticker === order.ticker);
    if ((order.action === "BUY" || order.action === "SHORT") && position)
      throw new Error("An existing position must be closed before reopening.");
    if (
      (order.action === "SELL" || order.action === "COVER") &&
      (!position ||
        Math.abs(position.quantity) < order.quantity ||
        (order.action === "SELL"
          ? position.quantity <= 0
          : position.quantity >= 0))
    )
      throw new Error("Position mismatch.");
    s.orders.push(structuredClone(order));
    s.events = [{ kind: "order", at: this.now(), data: { order } }];
    this.#commit(s);
  }

  /** Halts entries and cancels working entries; protective exits remain active. */
  halt(reason = "Council halted."): void {
    const s = this.current();
    s.manualHalted = true;
    s.events = [
      ...s.orders.map(
        (order): BrokerEvent => ({
          kind: "cancel",
          at: this.now(),
          data: { orderId: order.id, reason },
        }),
      ),
      { kind: "halt", at: this.now(), data: { reason } },
    ];
    s.orders = [];
    s.completed.push(...this.#state.orders.map((order) => order.id));
    this.#commit(s);
  }

  resume(): void {
    const s = this.current();
    if (s.dailyHalted)
      throw new Error("Daily loss halt lasts until the next UTC day.");
    if (!this.account().positionsMatch)
      throw new Error("Fresh position quotes are required.");
    s.manualHalted = false;
    s.events = [{ kind: "resume", at: this.now(), data: {} }];
    this.#commit(s);
  }

  /** Quotes drive accounting and stop/target/hold exits even during a manual halt. */
  mark(quotes: readonly Quote[]): void {
    const at = this.now();
    if (
      !quotes.length ||
      quotes.some((q) => !validQuote(q, at)) ||
      new Set(quotes.map((q) => q.ticker)).size !== quotes.length
    )
      throw new Error("Invalid or stale paper market data.");
    const s = this.current();
    const previousEquity = equityOf(s);
    const byTicker = new Map(s.quotes.map((q) => [q.ticker, q]));
    for (const q of quotes) {
      const prior = byTicker.get(q.ticker);
      if (prior && q.observedAt < prior.observedAt)
        throw new Error("Market data moved backwards.");
      byTicker.set(q.ticker, structuredClone(q));
    }
    s.quotes = [...byTicker.values()];
    s.events = [
      {
        kind: "mark",
        at,
        data: { observedAt: Math.min(...quotes.map((q) => q.observedAt)) },
      },
    ];
    if (dayAt(at) !== s.day) {
      // Carry prior close equity into the new day so the first gap is counted.
      s.day = dayAt(at);
      s.dayStartEquity = previousEquity;
      s.dailyHalted = false;
    }
    this.#dailyLimit(s);
    for (const p of [...s.positions]) {
      const q = quotes.find((q) => q.ticker === p.ticker);
      if (!q || q.observedAt < p.openedAt) continue;
      const mark = p.quantity > 0 ? q.bid : q.ask;
      const stopped =
        p.stopLoss !== null &&
        (p.quantity > 0 ? mark <= p.stopLoss : mark >= p.stopLoss);
      const target =
        p.takeProfit !== null &&
        (p.quantity > 0 ? mark >= p.takeProfit : mark <= p.takeProfit);
      const expired = at >= p.openedAt + p.maxHoldMs;
      if (!stopped && !target && !expired) continue;
      const action = p.quantity > 0 ? "SELL" : "COVER";
      // Quote-priced limit exit; gaps fill at the available quote, not the stop.
      const limit =
        action === "SELL"
          ? q.bid * (1 - s.slippageBps / 10_000)
          : q.ask * (1 + s.slippageBps / 10_000);
      const order: PaperOrder = {
        id: `exit:${s.id}:${p.ticker}:${p.openedAt}`,
        signalId: "protective-exit",
        ticker: p.ticker,
        type: "LIMIT",
        action,
        quantity: Math.abs(p.quantity),
        limit,
        stopLoss: null,
        takeProfit: null,
        maxHoldMs: 3_600_000,
        createdAt: at,
      };
      // Protective exit replaces a discretionary closing order, never doubles it.
      const replaced = s.orders.filter((o) => o.ticker === p.ticker);
      s.orders = s.orders.filter((o) => o.ticker !== p.ticker);
      for (const o of replaced) {
        s.completed.push(o.id);
        s.events.push({
          kind: "cancel",
          at,
          data: { orderId: o.id, reason: "protective exit" },
        });
      }
      s.events.push({
        kind: "order",
        at,
        data: {
          order,
          reason: stopped ? "stop-loss" : target ? "take-profit" : "max-hold",
        },
      });
      this.#fill(s, order, q);
    }
    for (const order of [...s.orders]) {
      if (at - order.createdAt > startingLimits.maxSignalAgeMs) {
        s.orders = s.orders.filter((o) => o.id !== order.id);
        s.completed.push(order.id);
        s.events.push({
          kind: "cancel",
          at,
          data: { orderId: order.id, reason: "stale order" },
        });
        continue;
      }
      const q = quotes.find((q) => q.ticker === order.ticker);
      if (!q || q.observedAt < order.createdAt) continue;
      this.#fill(s, order, q);
    }
    this.#dailyLimit(s);
    this.#commit(s);
  }

  #fill(s: PaperBrokerState, order: PaperOrder, q: Quote): void {
    const buy = order.action === "BUY" || order.action === "COVER";
    const price =
      (buy ? q.ask : q.bid) * (1 + ((buy ? 1 : -1) * s.slippageBps) / 10_000);
    if (buy ? price > order.limit : price < order.limit) return;
    const notional = price * order.quantity;
    const fee = (notional * s.feeBps) / 10_000;
    if (order.action === "BUY" && s.cash < notional + fee) return;
    const opening = order.action === "BUY" || order.action === "SHORT";
    const position = s.positions.find((p) => p.ticker === order.ticker);
    if (opening && position) throw new Error("Position mismatch.");
    if (!opening && (!position || Math.abs(position.quantity) < order.quantity))
      throw new Error("Position mismatch.");
    if (opening && s.id !== "buy-and-hold") {
      const stop = order.stopLoss;
      const target = order.takeProfit;
      const invalidBracket =
        stop === null ||
        target === null ||
        (buy
          ? !(stop < price && price < target)
          : !(target < price && price < stop));
      const rate = (s.feeBps + s.slippageBps) / 10_000;
      const perUnitRisk =
        stop === null
          ? Infinity
          : Math.abs(price - stop) + (price + stop) * rate;
      const markedPrice = buy ? q.bid : q.ask;
      const postEquity =
        equityOf(s) - fee - order.quantity * Math.abs(price - markedPrice);
      const exposure = order.quantity * Math.max(price, q.ask);
      const existing = s.positions.reduce((sum, p) => {
        const mark = s.quotes.find((quote) => quote.ticker === p.ticker);
        return sum + Math.abs(p.quantity) * (mark?.ask ?? p.entry);
      }, 0);
      if (
        invalidBracket ||
        perUnitRisk * order.quantity >
          postEquity * startingLimits.riskPerTrade ||
        exposure > postEquity * startingLimits.tickerExposure ||
        existing + exposure > postEquity * startingLimits.totalExposure
      ) {
        s.orders = s.orders.filter((o) => o.id !== order.id);
        s.completed.push(order.id);
        s.events.push({
          kind: "cancel",
          at: this.now(),
          data: {
            orderId: order.id,
            reason: "Entry bracket or risk capacity changed before fill.",
          },
        });
        return;
      }
    }
    s.cash += (buy ? -notional : notional) - fee;
    s.fees += fee;
    if (opening) {
      s.positions.push({
        ticker: order.ticker,
        quantity: buy ? order.quantity : -order.quantity,
        entry: price,
        openedAt: this.now(),
        stopLoss: order.stopLoss,
        takeProfit: order.takeProfit,
        maxHoldMs: order.maxHoldMs,
      });
    } else if (position) {
      position.quantity += buy ? order.quantity : -order.quantity;
      s.positions = s.positions.filter((p) => Math.abs(p.quantity) > 1e-12);
    }
    s.orders = s.orders.filter((o) => o.id !== order.id);
    s.completed.push(order.id);
    s.events.push({
      kind: "fill",
      at: this.now(),
      data: {
        orderId: order.id,
        signalId: order.signalId,
        ticker: order.ticker,
        action: order.action,
        quantity: order.quantity,
        price,
        fee,
        mode: "paper",
      },
    });
  }

  #dailyLimit(s: PaperBrokerState): void {
    if (equityOf(s) > s.dayStartEquity * (1 - startingLimits.dailyLoss)) return;
    if (!s.dailyHalted)
      s.events.push({
        kind: "halt",
        at: this.now(),
        data: { reason: "daily loss limit" },
      });
    s.dailyHalted = true;
    for (const order of s.orders) {
      s.completed.push(order.id);
      s.events.push({
        kind: "cancel",
        at: this.now(),
        data: { orderId: order.id, reason: "daily loss limit" },
      });
    }
    s.orders = [];
  }

  #commit(s: PaperBrokerState): void {
    s.updatedAt = this.now();
    validateState(s);
    if (!Number.isFinite(s.cash) || !Number.isFinite(equityOf(s)))
      throw new Error("Invalid paper accounting.");
    this.journal.append({
      at: this.now(),
      signalId: `broker:${s.id}`,
      kind: "broker",
      data: { state: s, equity: equityOf(s) },
    });
    this.#state = structuredClone(s);
  }
}
