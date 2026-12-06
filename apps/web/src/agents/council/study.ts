import type { Analyst } from "./contracts";
import type { CouncilSignal } from "./council";
import type { CouncilJournal } from "./journal";
import { PaperBroker } from "./paper-broker";
import { type CouncilContext, evaluateRisk, type Quote } from "./risk";

export class PaperStudy {
  readonly single: PaperBroker;
  readonly hold: PaperBroker;
  constructor(
    private readonly journal: CouncilJournal,
    private readonly now = Date.now,
  ) {
    this.single = new PaperBroker(journal, now, "analyst-only");
    this.hold = new PaperBroker(journal, now, "buy-and-hold");
  }

  mark(quotes: readonly Quote[]): void {
    this.single.mark(quotes);
    this.hold.mark(quotes);
    const state = this.hold.current();
    // Equal-weight, fully invested benchmark, initialized on the first quote set.
    // It does not use the council's strategy exposure limits.
    if (!state.positions.length && !state.completed.length) {
      for (const q of quotes) {
        const limit = q.ask * (1 + state.slippageBps / 10_000);
        const budget = state.initialEquity / quotes.length;
        const quantity =
          Math.floor(
            budget / (limit * (1 + state.feeBps / 10_000)) / q.quantityStep,
          ) * q.quantityStep;
        if (quantity <= 0) continue;
        this.hold.submit({
          id: `hold:${q.ticker}`,
          signalId: "buy-and-hold",
          type: "LIMIT",
          action: "BUY",
          ticker: q.ticker,
          quantity,
          limit,
          stopLoss: null,
          takeProfit: null,
          maxHoldMs: Number.MAX_SAFE_INTEGER,
          createdAt: this.now(),
        });
      }
      this.hold.mark(quotes);
    }
  }

  consider(
    signal: CouncilSignal,
    analyst: Analyst,
    context: CouncilContext,
    modelCost: number,
  ): void {
    this.single.chargeModel(modelCost);
    if (analyst.direction === "NO_TRADE" || context.newsStatus !== "CONFIRMED")
      return;
    const available = context.quotes.filter((q) =>
      context.watchlist.includes(q.ticker),
    );
    // A ticker is never inferred from model prose: use the supplied affected list.
    if (available.length !== 1) return;
    const q = available[0];
    const state = this.single.current();
    if (state.manualHalted || state.dailyHalted) return;
    const long = analyst.direction === "LONG";
    const entry = long
      ? q.ask * (1 + state.slippageBps / 10_000)
      : q.bid * (1 - state.slippageBps / 10_000);
    const decision = evaluateRisk({
      signalId: `analyst:${signal.signalId}`,
      receivedAt: signal.receivedAt,
      now: this.now(),
      halted: false,
      duplicate: false,
      context: { ...context, account: this.single.account() },
      scout: {
        pass: true,
        tickers: [q.ticker],
        event_type: "shared-news",
        published_at: context.publishedAt
          ? new Date(context.publishedAt).toISOString()
          : null,
        novelty_0to10: 0,
        reason: "Shared Scout selection, Analyst-only decision baseline.",
      },
      analyst,
      skeptic: {
        verdict: "NO_OBJECTION",
        strongest_counterargument: "No Skeptic in this baseline.",
      },
      proposal: {
        action: long ? "BUY" : "SHORT",
        ticker: q.ticker,
        entry_limit: entry,
        stop_loss: entry * (long ? 0.95 : 1.05),
        take_profit: entry * (long ? 1.1 : 0.9),
        max_hold: "1d",
        rationale:
          "Analyst-only baseline: fixed 5% stop, 10% target, 24-hour hold.",
      },
    });
    if (decision.allowed) this.single.submit(decision.order);
  }

  report(council: PaperBroker) {
    const entries = this.journal.entries();
    return [council, this.single, this.hold].map((broker) => {
      const s = broker.current();
      const history = entries.filter(
        (entry) =>
          entry.kind === "broker" &&
          (entry.data as { state?: { id?: string } })?.state?.id === s.id,
      );
      let peak = s.initialEquity;
      let drawdown = 0;
      let fills = 0;
      const observedDays = new Set<number>();
      let quoteUpdates = 0;
      for (const entry of history) {
        const data = entry.data as {
          equity: number;
          state: { events: { kind: string; at: number }[] };
        };
        peak = Math.max(peak, data.equity);
        drawdown = Math.max(
          drawdown,
          peak > 0 ? (peak - data.equity) / peak : 0,
        );
        fills += data.state.events.filter(
          (event) => event.kind === "fill",
        ).length;
        for (const event of data.state.events)
          if (event.kind === "mark") {
            quoteUpdates++;
            observedDays.add(Math.floor(event.at / 86_400_000));
          }
      }
      return {
        strategy: s.id,
        startedAt: s.startedAt,
        elapsedDays: (this.now() - s.startedAt) / 86_400_000,
        observedDays: observedDays.size,
        quoteUpdates,
        equity: broker.equity(),
        netPnl: broker.equity() - s.initialEquity,
        netReturn: broker.equity() / s.initialEquity - 1,
        fees: s.fees,
        modelCosts: s.modelCosts,
        slippageBps: s.slippageBps,
        maxDrawdown: drawdown,
        fills,
        openPositions: s.positions.length,
      };
    });
  }
}
