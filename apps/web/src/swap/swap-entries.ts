import {
  createSaucerSwap,
  type SwapQuote,
  type SwapRequest,
} from "@swarmex/saucerswap";
import type { AutoSpendPolicy } from "../settings/app-settings";
import { SigningSession } from "../swap-settings/signing-session";
import {
  type Confirmation,
  isWalletExecuting,
  type SwapClient,
  SwapSession,
  type SwapSessionOptions,
  type SwapSessionState,
  subscribeWalletExecution,
} from "./swap-session";

export type CouncilSwapVerdict = "PASS" | "REVIEW_REQUIRED";

export type CouncilSwapReview = Readonly<{
  verdict: CouncilSwapVerdict;
  rationale: string;
  accountId: string;
}>;

export type WardReviewInput = Readonly<{
  accountId: string;
  verdict: CouncilSwapVerdict | "REJECT";
  rationale: string;
  quote?: SwapQuote;
  rules?: string;
}>;

export type SwapEntriesOptions = SwapSessionOptions &
  Readonly<{
    autoSpend?: AutoSpendPolicy;
  }>;

export type SwapEntry = Readonly<{
  id: string;
  request: SwapRequest;
  state: SwapSessionState;
  review?: CouncilSwapReview;
}>;

export type SwapEntriesView = Readonly<{
  entries: readonly SwapEntry[];
  selected?: SwapEntry;
}>;

type Entry = Readonly<{
  id: string;
  request: SwapRequest;
  session: SwapSession;
  unsubscribe: () => void;
  review?: CouncilSwapReview;
}>;

type QueuedAutoSwap = Readonly<{
  accountId: string;
  quote: SwapQuote;
  reviewedRules: string | null;
  session: SwapSession;
}>;

/** Page-local collection. Selection is for browsing; only execute can submit. */
export class SwapEntries {
  readonly #client: SwapClient;
  readonly #signing: SigningSession;
  readonly #autoSpend?: AutoSpendPolicy;
  readonly #quoteOptions: Pick<SwapSessionOptions, "now" | "autoRefreshMs">;
  readonly #entries = new Map<string, Entry>();
  readonly #seenReviewQuotes = new WeakSet<SwapQuote>();
  readonly #listeners = new Set<() => void>();
  #autoQueue: QueuedAutoSwap[] = [];
  #queueSubscriptions: (() => void)[] = [];
  #processingQueue = false;
  #reprocessRequested = false;
  #stopped = false;
  #selectedId?: string;
  #nextId = 0;
  #view: SwapEntriesView = { entries: [] };

  constructor(options: SwapEntriesOptions = {}) {
    this.#client = options.client ?? createSaucerSwap({ network: "testnet" });
    this.#signing = options.signing ?? new SigningSession();
    this.#autoSpend = options.autoSpend;
    this.#quoteOptions = {
      now: options.now,
      autoRefreshMs: options.autoRefreshMs,
    };
  }

  get supportedAssets() {
    return this.#client.supportedAssets;
  }

  current = (): SwapEntriesView => {
    const entries = Array.from(this.#entries.values(), (entry, index) => {
      const state = entry.session.current();
      const previous = this.#view.entries[index];
      return previous?.id === entry.id && previous.state === state
        ? previous
        : {
            id: entry.id,
            request: entry.request,
            state,
            ...(entry.review ? { review: entry.review } : {}),
          };
    });
    const selected = entries.find(({ id }) => id === this.#selectedId);
    if (
      selected !== this.#view.selected ||
      entries.length !== this.#view.entries.length ||
      entries.some((entry, index) => entry !== this.#view.entries[index])
    ) {
      this.#view = { entries, selected };
    }
    return this.#view;
  };

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  #notify = () => {
    for (const listener of this.#listeners) listener();
  };

  /** Quote for Council review without adding an entry or granting execution. */
  quoteForCouncil = (request: SwapRequest): Promise<SwapQuote> =>
    this.#client.quoteSwap(request);

  /** Add a request without replacing or refreshing any other entry's quote. */
  async add(request: SwapRequest) {
    const id = String(++this.#nextId);
    const session = new SwapSession({
      client: this.#client,
      signing: this.#signing,
      ...this.#quoteOptions,
    });
    const terms = Object.freeze({ ...request });
    const unsubscribe = session.subscribe(this.#notify);
    this.#entries.set(id, { id, request: terms, session, unsubscribe });
    this.#selectedId ??= id;
    session.setAutoRefreshEnabled(this.#selectedId === id);
    await session.quote(terms);
    return { id, quoteState: session.current().quoteState };
  }

  /** Add a live Ward-reviewed quote without replacing existing entries or selection. */
  addWardReview(input: WardReviewInput): string | undefined {
    if (input.verdict === "REJECT" || !input.quote) return undefined;
    if (this.#seenReviewQuotes.has(input.quote)) return undefined;
    const now = (this.#quoteOptions.now ?? Date.now)();
    const expiresAtMs = Date.parse(input.quote.expiresAt);
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now) return undefined;
    const accountId = input.accountId.trim();
    const id = String(++this.#nextId);
    const quote = input.quote;
    this.#seenReviewQuotes.add(quote);
    const request: SwapRequest = Object.freeze({
      from: quote.from,
      to: quote.to,
      amount: quote.mode === "exact-out" ? quote.amountOut : quote.amountIn,
      mode: quote.mode,
    });
    const session = new SwapSession({
      client: this.#client,
      signing: this.#signing,
      now: this.#quoteOptions.now,
      autoRefreshMs: false,
      reviewed: { accountId, quote },
    });
    const review: CouncilSwapReview = Object.freeze({
      verdict: input.verdict,
      rationale: input.rationale,
      accountId,
    });
    const autoEligible =
      input.verdict === "PASS" &&
      Boolean(this.#autoSpend?.isEnabled(accountId));
    const unsubscribe = session.subscribe(() => {
      if (this.#autoQueue.length > 0) this.#processAutoQueue();
      this.#notify();
    });
    this.#entries.set(id, { id, request, session, unsubscribe, review });
    this.#selectedId ??= id;
    if (autoEligible) {
      const reviewedRules =
        input.rules ?? this.#autoSpend?.readWardRules(accountId) ?? null;
      this.#autoQueue.push({
        accountId,
        quote,
        reviewedRules,
        session,
      });
      this.#processAutoQueue();
    }
    this.#notify();
    return id;
  }

  #syncQueueSubscriptions() {
    if (this.#autoQueue.length > 0 && this.#queueSubscriptions.length === 0) {
      this.#queueSubscriptions.push(
        subscribeWalletExecution(() => this.#processAutoQueue()),
        this.#signing.subscribe(() => this.#processAutoQueue()),
      );
      if (this.#autoSpend) {
        this.#queueSubscriptions.push(
          this.#autoSpend.subscribe(() => this.#processAutoQueue()),
        );
      }
    } else if (
      this.#autoQueue.length === 0 &&
      this.#queueSubscriptions.length > 0
    ) {
      for (const unsubscribe of this.#queueSubscriptions) unsubscribe();
      this.#queueSubscriptions = [];
    }
  }

  #skipReason(item: QueuedAutoSwap): string | undefined {
    if (this.#stopped) return "Auto-execution stopped before submission.";
    const sessionReason = item.session.reviewedInvalidReason();
    if (sessionReason) return sessionReason;
    if (item.session.current().activeQuote !== item.quote) {
      return "Council quote expired before submission.";
    }
    const currentRules = this.#autoSpend?.readWardRules(item.accountId) ?? null;
    if (currentRules === null || currentRules !== item.reviewedRules) {
      return "Ward's review rules changed before submission.";
    }
    if (!this.#autoSpend?.isEnabled(item.accountId)) {
      return "Auto-spend permission was disabled before submission.";
    }
    return undefined;
  }

  #drainAutoQueue() {
    const queue = this.#autoQueue;
    const remaining: QueuedAutoSwap[] = [];
    const blockedAccounts = new Set<string>();
    for (const item of queue) {
      const reason = this.#skipReason(item);
      if (reason) {
        item.session.skip(reason);
        continue;
      }
      if (
        blockedAccounts.has(item.accountId) ||
        isWalletExecuting(item.accountId)
      ) {
        item.session.setWaiting(
          "Waiting for another swap on this account to finish.",
        );
        blockedAccounts.add(item.accountId);
        remaining.push(item);
        continue;
      }
      blockedAccounts.add(item.accountId);
      void item.session.executeAutomatic();
    }
    this.#autoQueue = remaining;
  }

  #processAutoQueue = () => {
    if (this.#processingQueue) {
      this.#reprocessRequested = true;
      return;
    }
    this.#processingQueue = true;
    try {
      do {
        this.#reprocessRequested = false;
        this.#drainAutoQueue();
      } while (this.#reprocessRequested);
    } finally {
      this.#processingQueue = false;
      this.#syncQueueSubscriptions();
    }
  };

  select(id: string) {
    if (id === this.#selectedId || !this.#entries.has(id)) return;
    const previousId = this.#selectedId;
    this.#selectedId = id;
    if (previousId !== undefined)
      this.#entries.get(previousId)?.session.setAutoRefreshEnabled(false);
    this.#entries.get(id)?.session.setAutoRefreshEnabled(true);
    this.#notify();
  }

  #selectedSession(id: string) {
    return id === this.#selectedId ? this.#entries.get(id)?.session : undefined;
  }

  confirm(id: string) {
    return this.#selectedSession(id)?.confirm();
  }

  cancelConfirmation(id: string) {
    this.#selectedSession(id)?.cancelConfirmation();
  }

  async execute(id: string, confirmation: Confirmation | undefined) {
    if (!confirmation) return false;
    return (await this.#selectedSession(id)?.execute(confirmation)) ?? false;
  }

  leavePage = () => {
    this.#stopped = true;
    this.#processAutoQueue();
    this.#signing.clearKey();
    for (const { session } of this.#entries.values()) session.leavePage();
  };

  resume = () => {
    this.#stopped = false;
    for (const { session } of this.#entries.values()) session.start();
  };

  dispose() {
    this.#autoQueue = [];
    this.#syncQueueSubscriptions();
    for (const { session, unsubscribe } of this.#entries.values()) {
      unsubscribe();
      session.dispose();
    }
    this.#entries.clear();
    this.#selectedId = undefined;
    this.#notify();
    this.#listeners.clear();
  }
}
