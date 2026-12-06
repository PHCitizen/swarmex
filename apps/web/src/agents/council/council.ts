import type * as t from "@sinclair/typebox";
import type { Events } from "@swarmex/events";
import type { AppEvent } from "../../app-event";
import type { ChatCompletion } from "../../game/completion/chat-completion";
import { createCompletionRequestId } from "../../game/completion/completion-request-id";
import {
  type Analyst,
  analystSchema,
  councilRules,
  managerSchema,
  parseOutput,
  type Stage,
  scoutSchema,
  skepticSchema,
  stageInstructions,
} from "./contracts";
import type { CouncilJournal, JournalEntry } from "./journal";
import type { PaperBroker } from "./paper-broker";
import { PaperExecutor } from "./paper-executor";
import type { CouncilPreferences } from "./preferences";
import {
  type CouncilContext,
  evaluateRisk,
  type Quote,
  type RiskInput,
  startingLimits,
} from "./risk";

export type CouncilSignal = Readonly<{
  signalId: string;
  headlines: string;
  receivedAt: number;
  newsItems?: readonly Extract<Events, { type: "news:item" }>[];
}>;

export type CouncilView = Readonly<{
  pending: boolean;
  halted: boolean;
  action: "NO_TRADE" | "PAPER_ORDER" | "AWAITING_NEWS" | "AWAITING_APPROVAL";
  reason: string;
  news?: CouncilSignal;
  approval?: Extract<
    ReturnType<typeof evaluateRisk>,
    { allowed: true }
  >["order"];
}>;

type Options = Readonly<{
  completion: ChatCompletion;
  completions?: Partial<Record<Stage, ChatCompletion>>;
  readContext: (signal: CouncilSignal) => Promise<CouncilContext>;
  journal: CouncilJournal;
  now?: () => number;
  broker?: PaperBroker;
  preferences?: () => CouncilPreferences;
  requireNewsConfirmation?: boolean;
  requireApproval?: boolean;
  onAnalyst?: (
    signal: CouncilSignal,
    analyst: Analyst,
    context: CouncilContext,
  ) => void;
}>;

const speakers: Record<Stage, string> = {
  scout: "mira",
  analyst: "orin",
  skeptic: "sable",
  "portfolio-manager": "orin",
};

/** Trading decisions are independent of the Council Room's animation lifecycle. */
export class AiCouncil {
  readonly #executor = new PaperExecutor();
  readonly #listeners = new Set<() => void>();
  readonly #seen: Set<string>;
  readonly #now: () => number;
  #queue: Promise<void> = Promise.resolve();
  #closed = false;
  #journalFailed = false;
  #view: CouncilView = {
    pending: false,
    halted: false,
    action: "NO_TRADE",
    reason: "Paper only. Waiting for Mira.",
  };
  #events?: Pick<AppEvent, "dispatchEvent">;
  #newsQueue: CouncilSignal[] = [];
  #confirmed = new Map<string, string>();
  #approval?: { input: RiskInput; signal: CouncilSignal };

  constructor(private readonly options: Options) {
    this.#now = options.now ?? Date.now;
    const entries = options.journal.entries();
    this.#seen = new Set(
      entries
        .filter((entry) => entry.kind === "input")
        .map((entry) => entry.signalId),
    );
    // A page reload must not silently clear a manual or error-induced halt.
    if (options.broker) {
      const state = options.broker.current();
      if (state.manualHalted || state.dailyHalted)
        this.#view = {
          ...this.#view,
          halted: true,
          reason:
            "Paper account is halted. Refresh data, then explicitly resume.",
        };
    } else if (
      entries.some((entry) => entry.kind === "halt" || entry.kind === "error")
    )
      this.#stop(
        "Council remains halted; inspect and archive its journal before restarting.",
      );
    // A paper order is not replayed after a reload: broker state is not inferred.
    else if (entries.some((entry) => entry.kind === "order"))
      this.#stop(
        "Previous paper orders require reconciliation before restarting.",
      );
  }

  current = (): CouncilView => this.#view;
  canReviewNews = (): boolean => !this.#closed && !this.#journalFailed;
  paperAccount = () => this.options.broker?.current();
  /** Journals Mira's existing partial Scout, including batches she rejects. */
  readonly newsCompletion: ChatCompletion = {
    createChatCompletion: async (messages, options) => {
      const signalId = `mira-prefilter:${options.sessionId}`;
      try {
        this.#ensureNewsReady();
        this.#record(signalId, "request", {
          stage: "mira-prefilter",
          messages,
          model: this.options.preferences?.().models.scout || "default",
        });
        this.options.broker?.chargeModel(
          this.options.preferences?.().modelCostPerCallUsd ?? 0,
        );
        await this.#flushJournal();
        this.#ensureNewsReady();
        const raw = await this.options.completion.createChatCompletion(
          messages,
          {
            ...options,
            model: this.options.preferences?.().models.scout || undefined,
          },
        );
        this.#record(signalId, "output", { stage: "mira-prefilter", raw });
        await this.#flushJournal();
        this.#ensureNewsReady();
        return raw;
      } catch {
        if (!this.#closed) {
          this.#stop("Mira's Scout or journal failed. NO_TRADE; halted.");
          this.#record(signalId, "error", { reason: this.#view.reason });
        }
        throw new Error("Mira's Scout is unavailable.");
      }
    },
  };
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  connect(
    events: Pick<AppEvent, "addEventListener" | "dispatchEvent">,
  ): () => void {
    this.#events = events;
    const stop = events.addEventListener(
      "council:start",
      ({ headlines, newsItems }) => {
        const signal = {
          signalId: newsItems?.length
            ? JSON.stringify(
                newsItems.map((item) => [item.sourceUrl, item.identity]).sort(),
              )
            : `mira:${headlines}`,
          headlines,
          receivedAt: this.#now(),
          ...(newsItems ? { newsItems } : {}),
        };
        if (this.options.requireNewsConfirmation) this.#queueNews(signal);
        else void this.consider(signal);
      },
    );
    return () => {
      stop();
      this.#events = undefined;
      this.close();
    };
  }

  consider(signal: CouncilSignal): Promise<void> {
    // Serial decisions ensure pending orders reserve capacity before the next run.
    const snapshot = structuredClone(signal);
    const result = this.#queue.then(() => this.#run(snapshot));
    this.#queue = result.catch(() =>
      this.#stop("Council failed; manual inspection required."),
    );
    return this.#queue;
  }

  halt = (): void => {
    this.#stop("Manual kill switch is on.");
    try {
      this.#record("manual", "halt", { reason: this.#view.reason });
    } catch {
      // #record already halted the executor; the control remains usable.
    }
  };

  confirmNews = (fundamentals: string): void => {
    const signal = this.#view.news;
    if (!signal || this.#view.halted || !fundamentals.trim()) return;
    const items = signal.newsItems;
    const safeSource = (text: string | undefined) => {
      const url = URL.parse(text ?? "");
      return (
        !!url &&
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    };
    if (
      !items?.length ||
      items.some(
        (item) =>
          !item.publishedAt ||
          !item.articleUrl ||
          !safeSource(item.articleUrl) ||
          !safeSource(item.sourceUrl) ||
          !Number.isFinite(Date.parse(item.publishedAt)) ||
          Date.parse(item.publishedAt) > this.#now() ||
          this.#now() - Date.parse(item.publishedAt) >
            startingLimits.maxSignalAgeMs,
      )
    ) {
      this.rejectNews("Missing, stale or invalid publication/source metadata.");
      return;
    }
    this.#record(signal.signalId, "confirmation", {
      source: "human",
      signal,
      fundamentals: fundamentals.trim(),
    });
    this.#confirmed.set(signal.signalId, fundamentals.trim());
    this.#publish({ ...this.#view, news: undefined, pending: true });
    void this.consider(signal);
  };

  rejectNews = (reason = "Human rejected the news."): void => {
    const signal = this.#view.news;
    if (!signal) return;
    this.#seen.add(signal.signalId);
    this.#record(signal.signalId, "input", signal);
    this.#decision(signal, reason);
    this.#nextNews();
  };

  approve = async (): Promise<void> => {
    const pending = this.#approval;
    if (!pending || this.#view.halted || this.#closed) return;
    this.#approval = undefined;
    this.#publish({ ...this.#view, pending: true });
    try {
      const context = await this.#readContext(pending.signal);
      this.#ensureActive();
      this.#checkHealth(context);
      const risk = evaluateRisk({
        ...pending.input,
        context,
        now: this.#now(),
        halted: this.#view.halted,
      });
      this.#record(pending.signal.signalId, "approval", {
        source: "human",
        risk,
        context,
      });
      if (
        !risk.allowed ||
        risk.order.quantity > (this.#view.approval?.quantity ?? 0)
      ) {
        this.#decision(
          pending.signal,
          risk.allowed
            ? "Risk changed; a new review is required."
            : risk.reason,
        );
        return;
      }
      await this.#submit(pending.signal, risk.order);
    } catch {
      this.#stop("Approval refresh failed. NO_TRADE; halted.");
      this.#record(pending.signal.signalId, "error", {
        reason: this.#view.reason,
      });
    } finally {
      this.#nextNews();
    }
  };

  rejectOrder = (): void => {
    if (!this.#approval) return;
    const { signal } = this.#approval;
    this.#approval = undefined;
    this.#decision(signal, "Human rejected the proposed order.");
    this.#nextNews();
  };

  resume = (): void => {
    if (!this.options.broker || this.#closed) return;
    try {
      this.options.broker.resume();
      this.#record("manual", "resume", { source: "human" });
      this.#publish({
        pending: false,
        halted: false,
        action: "NO_TRADE",
        reason: "Resumed by human. Paper only.",
      });
      this.#nextNews();
    } catch {
      this.#publish({
        ...this.#view,
        reason:
          "Cannot resume: refresh quotes or wait for the next UTC day after a daily-loss halt.",
      });
    }
  };

  close(): void {
    this.#closed = true;
    if (!this.options.broker) this.#executor.halt();
    this.#listeners.clear();
  }

  exportJournal = (): string =>
    JSON.stringify(this.options.journal.entries(), null, 2);

  /** Simulated fills are journaled; no automatic execution or broker API is attached. */
  matchPaperQuote(quote: Quote): void {
    if (this.options.broker) {
      this.markPaperQuotes([quote]);
      return;
    }
    if (this.#closed || this.#view.halted) return;
    const fills = this.#executor.match(quote, this.#now());
    for (const fill of fills) this.#record(fill.signalId, "fill", fill);
    if (fills.length > 0) {
      // A simulator has no authoritative account ledger. Never reuse an old
      // account snapshot after a fill or pretend protective exits are active.
      this.#stop(
        "Paper fill recorded. Account reconciliation is required before further orders.",
      );
      this.#record("paper", "halt", { reason: this.#view.reason });
    }
  }

  markPaperQuotes(quotes: readonly Quote[]): void {
    if (this.#closed || !this.options.broker) return;
    try {
      this.options.broker.mark(quotes);
      const s = this.options.broker.current();
      if (s.dailyHalted && !this.#view.halted)
        this.#stop("Daily loss limit reached. Trading is halted.");
      else this.#publish({ ...this.#view });
    } catch {
      this.#stop(
        "Market/account update failed. New orders halted; protective exits retry on fresh data.",
      );
    }
  }

  marketUnavailable(): void {
    if (this.#closed) return;
    this.#stop(
      "Market data unavailable. New orders halted; protective exits retry on fresh data.",
    );
    this.#record("market", "error", { reason: this.#view.reason });
  }

  async #run(signal: CouncilSignal): Promise<void> {
    if (this.#closed || this.#view.halted) return;
    if (this.#seen.has(signal.signalId)) {
      this.#decision(signal, "Duplicate signal/order.");
      return;
    }
    this.#publish({
      ...this.#view,
      pending: true,
      action: "NO_TRADE",
      reason: "Council is considering Mira's news.",
    });
    try {
      this.#seen.add(signal.signalId);
      this.#record(signal.signalId, "input", signal);
      const context = await this.#readContext(signal);
      this.#ensureActive();
      this.#record(signal.signalId, "input", { context });
      this.#checkHealth(context);
      const scout = await this.#ask("scout", scoutSchema, signal, {
        signal,
        context,
      });
      if (!scout.pass) return this.#decision(signal, scout.reason);
      const analyst = await this.#ask("analyst", analystSchema, signal, {
        signal,
        context,
        scout,
      });
      this.options.onAnalyst?.(signal, analyst, {
        ...context,
        quotes: context.quotes.filter((q) => scout.tickers.includes(q.ticker)),
      });
      const skeptic = await this.#ask("skeptic", skepticSchema, signal, {
        signal,
        context,
        scout,
        analyst,
      });
      const proposal = await this.#ask(
        "portfolio-manager",
        managerSchema,
        signal,
        { signal, context, scout, analyst, skeptic },
      );
      // Refresh code-owned facts after potentially slow model calls.
      const latest = await this.#readContext(signal);
      this.#ensureActive();
      this.#record(signal.signalId, "input", { executionContext: latest });
      this.#checkHealth(latest);
      const pending = (this.options.broker ? [] : this.#executor.orders()).map(
        (order) => ({
          ticker: order.ticker,
          notional: order.quantity * order.limit,
        }),
      );
      const risk = evaluateRisk({
        signalId: signal.signalId,
        receivedAt: signal.receivedAt,
        now: this.#now(),
        halted: this.#view.halted,
        duplicate: false,
        context: {
          ...latest,
          account: latest.account && {
            ...latest.account,
            pending: [...latest.account.pending, ...pending],
          },
        },
        scout,
        analyst,
        skeptic,
        proposal,
      });
      this.#record(signal.signalId, "decision", risk);
      if (!risk.allowed) return this.#decision(signal, risk.reason);
      if (this.options.requireApproval) {
        this.#approval = {
          signal,
          input: {
            signalId: signal.signalId,
            receivedAt: signal.receivedAt,
            now: this.#now(),
            halted: false,
            duplicate: false,
            context: latest,
            scout,
            analyst,
            skeptic,
            proposal,
          },
        };
        this.#publish({
          pending: false,
          halted: false,
          action: "AWAITING_APPROVAL",
          reason:
            "Review and approve this paper limit order. Nothing has been submitted.",
          approval: risk.order,
        });
        return;
      }
      this.#ensureActive();
      await this.#submit(signal, risk.order);
    } catch {
      if (this.#closed) return;
      const reason = this.#view.halted
        ? this.#view.reason
        : "Council data, output, provider or journal failed. NO_TRADE; halted.";
      this.#stop(reason);
      // Never persist provider exceptions: they can contain credentials.
      this.#record(signal.signalId, "error", { reason });
    } finally {
      if (!this.#approval) this.#nextNews();
    }
  }

  async #ask<S extends t.TSchema>(
    stage: Stage,
    schema: S,
    signal: CouncilSignal,
    data: unknown,
  ): Promise<t.Static<S>> {
    this.#ensureActive();
    const messages = [
      {
        role: "system" as const,
        content: `${councilRules}\n${stageInstructions[stage]}`,
      },
      {
        role: "user" as const,
        content: `Supplied data only:\n${JSON.stringify(data)}`,
      },
    ];
    const model = this.options.preferences?.().models[stage] || undefined;
    this.#record(signal.signalId, "request", {
      stage,
      messages,
      model: model ?? "default",
    });
    this.options.broker?.chargeModel(
      this.options.preferences?.().modelCostPerCallUsd ?? 0,
    );
    await this.#flushJournal();
    this.#ensureActive();
    const completion =
      this.options.completions?.[stage] ?? this.options.completion;
    const raw = await completion.createChatCompletion(messages, {
      sessionId: `ai-council:${stage}:${createCompletionRequestId()}`,
      ...(model ? { model } : {}),
    });
    this.#record(signal.signalId, "output", { stage, raw });
    await this.#flushJournal();
    this.#ensureActive();
    const result = parseOutput(schema, raw);
    this.#events?.dispatchEvent({
      type: "character:speak",
      agentId: speakers[stage],
      text: `${stage}: ${JSON.stringify(result)}`,
    });
    return result;
  }

  #checkHealth(context: CouncilContext): void {
    if (
      context.account &&
      (!context.account.apiHealthy || !context.account.positionsMatch)
    )
      throw new Error("Unsafe account state.");
    if (
      context.account &&
      context.account.equity <=
        context.account.dayStartEquity * (1 - startingLimits.dailyLoss)
    ) {
      this.#stop("Daily loss limit reached. Trading is halted.");
      throw new Error("Daily loss limit reached.");
    }
  }

  #ensureActive(): void {
    if (!this.canReviewNews() || this.#view.halted)
      throw new Error("Council is stopped.");
  }

  #ensureNewsReady(): void {
    if (!this.canReviewNews()) throw new Error("News review is unavailable.");
  }

  async #flushJournal(): Promise<void> {
    try {
      await this.options.journal.flush?.();
    } catch {
      this.#journalFailed = true;
      this.#stop("Journal unavailable. NO_TRADE; halted.");
      throw new Error("Council journal unavailable.");
    }
  }

  #record(signalId: string, kind: JournalEntry["kind"], data: unknown): void {
    try {
      this.options.journal.append({ at: this.#now(), signalId, kind, data });
    } catch {
      this.#journalFailed = true;
      this.#stop("Journal unavailable. NO_TRADE; halted.");
      throw new Error("Council journal unavailable.");
    }
  }

  #decision(signal: CouncilSignal, reason: string): void {
    this.#record(signal.signalId, "decision", { action: "NO_TRADE", reason });
    this.#publish({
      ...this.#view,
      pending: false,
      action: "NO_TRADE",
      reason,
      approval: undefined,
      news: undefined,
    });
  }

  #stop(reason: string): void {
    this.#approval = undefined;
    if (this.options.broker) {
      try {
        this.options.broker.halt(reason);
      } catch {
        /* Fail closed even if storage is unavailable. */
      }
    } else this.#executor.halt();
    this.#publish({ pending: false, halted: true, action: "NO_TRADE", reason });
  }

  #queueNews(signal: CouncilSignal): void {
    if (
      this.#closed ||
      this.#seen.has(signal.signalId) ||
      this.#confirmed.has(signal.signalId) ||
      this.#view.news?.signalId === signal.signalId ||
      this.#newsQueue.some((s) => s.signalId === signal.signalId)
    )
      return;
    this.#newsQueue.push(structuredClone(signal));
    this.#nextNews();
  }

  #nextNews(): void {
    if (
      this.#closed ||
      this.#view.halted ||
      this.#view.pending ||
      this.#view.news ||
      this.#approval
    )
      return;
    const news = this.#newsQueue.shift();
    if (news)
      this.#publish({
        pending: false,
        halted: false,
        action: "AWAITING_NEWS",
        reason:
          "Verifier is skipped. A human must check the original sources before analysis.",
        news,
      });
  }

  async #readContext(signal: CouncilSignal): Promise<CouncilContext> {
    const context = structuredClone(await this.options.readContext(signal));
    const fundamentals = this.#confirmed.get(signal.signalId);
    if (fundamentals && context.newsStatus !== "FALSE") {
      return {
        ...context,
        newsStatus: "CONFIRMED",
        market: { supplied: context.market, humanSourceNotes: fundamentals },
      };
    }
    return context;
  }

  async #submit(
    signal: CouncilSignal,
    order: NonNullable<CouncilView["approval"]>,
  ): Promise<void> {
    this.#ensureActive();
    this.#record(signal.signalId, "order", { mode: "paper", order });
    await this.#flushJournal();
    this.#ensureActive();
    if (this.options.broker) this.options.broker.submit(order);
    else this.#executor.submit(order);
    await this.#flushJournal();
    this.#ensureActive();
    this.#publish({
      pending: false,
      halted: false,
      action: "PAPER_ORDER",
      reason: `${order.action} ${order.quantity} ${order.ticker} limit ${order.limit} (paper, not filled).`,
    });
  }

  #publish(view: CouncilView): void {
    this.#view = view;
    for (const listener of this.#listeners) listener();
  }
}
