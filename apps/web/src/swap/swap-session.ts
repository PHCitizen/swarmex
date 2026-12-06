import {
  createSaucerSwap,
  isNumericTestnetAccountId,
  type SigningCredentials,
  type SwapOutcome,
  type SwapQuote,
  type SwapRequest,
  type SwapTransaction,
} from "@swarmex/saucerswap";
import {
  SigningSession,
  type SigningSessionView,
} from "../swap-settings/signing-session";
import { type QuoteState, SwapQuoteSession } from "./swap-quote-session";

export type { QuoteState };

export type Confirmation = Readonly<{ accountId: string; quote: SwapQuote }>;

export type Attempt =
  | SwapOutcome
  | Readonly<{
      status: "running";
      transactions: readonly SwapTransaction[];
    }>;

export type SwapClient = Pick<
  ReturnType<typeof createSaucerSwap>,
  "quoteSwap" | "executeQuotedSwap" | "supportedAssets"
> & {
  maxTransactionFeeHbar: number;
};

export type SwapSessionOptions = Readonly<{
  signing?: SigningSession;
  client?: SwapClient;
  now?: () => number;
  /** Interval in ms to auto-refresh an active quote, or false to disable polling. */
  autoRefreshMs?: number | false;
  /** Pre-quoted Council review bound to a specific wallet account without auto-refresh. */
  reviewed?: Readonly<{ accountId: string; quote: SwapQuote }>;
}>;

export type SwapSessionState = Readonly<{
  quoteState: QuoteState;
  activeQuote?: SwapQuote;
  refreshing: boolean;
  accountId: string;
  hasKey: boolean;
  walletInvalidated?: boolean;
  confirmation?: Confirmation;
  attempt?: Attempt;
  canConfirm: boolean;
  canExecute: boolean;
  supportedAssets: SwapClient["supportedAssets"];
  maxFee: number;
}>;

// All SwapSessions in this page use Hedera testnet, including the Debugger.
const executingWallets = new Set<string>();
const executionListeners = new Set<() => void>();

function notifyWalletExecutionChanged() {
  for (const listener of executionListeners) listener();
}

const DEFAULT_AUTO_REFRESH_MS = 15_000;
const MAX_TIMEOUT_MS = 2_147_483_647;

function clampDelay(ms: number) {
  return Math.max(0, Math.min(ms, MAX_TIMEOUT_MS));
}

function sameState(a: SwapSessionState, b: SwapSessionState) {
  return (
    a.quoteState === b.quoteState &&
    a.activeQuote === b.activeQuote &&
    a.refreshing === b.refreshing &&
    a.accountId === b.accountId &&
    a.hasKey === b.hasKey &&
    Boolean(a.walletInvalidated) === Boolean(b.walletInvalidated) &&
    a.confirmation === b.confirmation &&
    a.attempt === b.attempt &&
    a.canConfirm === b.canConfirm &&
    a.canExecute === b.canExecute &&
    a.supportedAssets === b.supportedAssets &&
    a.maxFee === b.maxFee
  );
}

/**
 * Headless swap session unifying quoting (with expiry & auto-refresh),
 * human confirmation gating, and single-use execution.
 */
export class SwapSession {
  readonly #client: SwapClient;
  readonly #quotes: SwapQuoteSession;
  readonly #signing: SigningSession;
  readonly #now: () => number;
  readonly #autoRefreshMs: number | false;
  readonly #used = new WeakSet<SwapQuote>();
  readonly #listeners = new Set<() => void>();

  #signingView: SigningSessionView;
  readonly #boundAccountId?: string;
  #walletInvalidated = false;
  #confirmation?: Confirmation;
  #attempt?: Attempt;
  #active?: AbortController;
  #snapshot: SwapSessionState;
  #activeRequest?: SwapRequest;
  #autoUpdateActive = true;
  #autoRefreshEnabled = true;
  #refreshing = false;
  #refreshToken = 0;
  #expiryTimer?: ReturnType<typeof setTimeout>;
  #refreshTimer?: ReturnType<typeof setTimeout>;
  #unsubQuotes?: () => void;
  #unsubSigning?: () => void;

  constructor(options: SwapSessionOptions = {}) {
    this.#client = options.client ?? createSaucerSwap({ network: "testnet" });
    this.#now = options.now ?? Date.now;
    this.#autoRefreshMs = options.autoRefreshMs ?? DEFAULT_AUTO_REFRESH_MS;
    this.#signing = options.signing ?? new SigningSession();
    this.#signingView = this.#signing.current();
    this.#quotes = new SwapQuoteSession(this.#client.quoteSwap);
    if (options.reviewed) {
      this.#boundAccountId = options.reviewed.accountId.trim();
      this.#walletInvalidated =
        this.#signingView.accountId.trim() !== this.#boundAccountId;
      this.#quotes.seedQuote(options.reviewed.quote, this.#now());
    }
    this.#snapshot = this.#buildState();
    if (options.reviewed) this.#scheduleTimers();
  }

  #canConfirm(
    quote: SwapQuote | undefined,
    signingView: SigningSessionView,
  ): quote is SwapQuote {
    return (
      !!quote &&
      !this.#walletInvalidated &&
      this.#now() < Date.parse(quote.expiresAt) &&
      !this.#used.has(quote) &&
      !this.#active &&
      signingView.hasKey &&
      isNumericTestnetAccountId(signingView.accountId)
    );
  }

  #buildState(): SwapSessionState {
    const signingView = this.#signing.current();
    if (signingView !== this.#signingView) {
      this.#signingView = signingView;
      this.#confirmation = undefined;
    }
    if (
      this.#boundAccountId !== undefined &&
      signingView.accountId.trim() !== this.#boundAccountId
    ) {
      this.#walletInvalidated = true;
    }

    const quoteState = this.#quotes.current();
    const activeQuote =
      quoteState.status === "quoted" ? quoteState.quote : undefined;
    const canConfirm = this.#canConfirm(activeQuote, signingView);
    const confirmation =
      this.#confirmation?.quote === activeQuote && canConfirm
        ? this.#confirmation
        : undefined;

    return {
      quoteState,
      activeQuote,
      refreshing: this.#refreshing,
      accountId: signingView.accountId,
      hasKey: signingView.hasKey,
      ...(this.#walletInvalidated ? { walletInvalidated: true } : {}),
      confirmation,
      attempt: this.#attempt,
      canConfirm,
      canExecute:
        confirmation !== undefined &&
        !executingWallets.has(signingView.accountId),
      supportedAssets: this.#client.supportedAssets,
      maxFee: this.#client.maxTransactionFeeHbar,
    };
  }

  #sync(notify: boolean) {
    const next = this.#buildState();
    if (sameState(this.#snapshot, next)) return;
    this.#snapshot = next;
    if (notify) {
      for (const listener of this.#listeners) listener();
    }
  }

  #onWalletExecutionChanged = () => this.#sync(true);

  #attachSources() {
    executionListeners.add(this.#onWalletExecutionChanged);
    if (!this.#unsubQuotes) {
      this.#unsubQuotes = this.#quotes.subscribe(() => this.#sync(true));
    }
    if (!this.#unsubSigning) {
      this.#unsubSigning = this.#signing.subscribe(() => {
        this.#sync(true);
        if (
          this.#autoUpdateActive &&
          this.#activeRequest &&
          !this.#refreshTimer
        ) {
          this.#scheduleTimers();
        }
      });
    }
  }

  #detachSourcesIfUnused() {
    if (this.#listeners.size > 0) return;
    executionListeners.delete(this.#onWalletExecutionChanged);
    this.#unsubQuotes?.();
    this.#unsubQuotes = undefined;
    this.#unsubSigning?.();
    this.#unsubSigning = undefined;
  }

  #clearTimers() {
    if (this.#expiryTimer !== undefined) {
      clearTimeout(this.#expiryTimer);
      this.#expiryTimer = undefined;
    }
    if (this.#refreshTimer !== undefined) {
      clearTimeout(this.#refreshTimer);
      this.#refreshTimer = undefined;
    }
  }

  #setRefreshing(value: boolean) {
    if (this.#refreshing === value) return;
    this.#refreshing = value;
    this.#sync(true);
  }

  #isAutoRefreshPaused() {
    if (!this.#autoRefreshEnabled || this.#refreshing) return true;
    const state = this.#buildState();
    return (
      state.attempt?.status === "running" || state.confirmation !== undefined
    );
  }

  #scheduleTimers() {
    this.#clearTimers();
    if (!this.#autoUpdateActive) return;

    const quoteState = this.#quotes.current();
    if (quoteState.status === "quoted") {
      const remaining = this.#quotes.refreshExpiry(this.#now());
      if (remaining !== undefined) {
        this.#expiryTimer = setTimeout(() => {
          this.#expiryTimer = undefined;
          if (!this.#autoUpdateActive) return;
          this.#quotes.refreshExpiry(this.#now());
          this.#scheduleTimers();
        }, clampDelay(remaining));
      }
    }

    const status = this.#quotes.current().status;
    if (
      this.#autoRefreshMs !== false &&
      this.#activeRequest &&
      !this.#isAutoRefreshPaused() &&
      (status === "quoted" || status === "expired" || status === "error")
    ) {
      this.#refreshTimer = setTimeout(() => {
        this.#refreshTimer = undefined;
        void this.#refreshActiveQuote();
      }, clampDelay(this.#autoRefreshMs));
    }
  }

  async #refreshActiveQuote() {
    if (
      !this.#autoUpdateActive ||
      !this.#activeRequest ||
      this.#isAutoRefreshPaused()
    ) {
      return;
    }
    const request = this.#activeRequest;
    const token = ++this.#refreshToken;
    this.#setRefreshing(true);
    if (token !== this.#refreshToken) return;
    try {
      await this.#quotes.getQuote(request, { background: true });
    } finally {
      if (token === this.#refreshToken) {
        this.#setRefreshing(false);
        if (this.#autoUpdateActive && this.#activeRequest === request) {
          this.#scheduleTimers();
        }
      }
    }
  }

  current = (): SwapSessionState => {
    this.#sync(false);
    return this.#snapshot;
  };

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    this.#attachSources();
    return () => {
      this.#listeners.delete(listener);
      this.#detachSourcesIfUnused();
    };
  };

  /** Start or resume quote expiry & auto-refresh timers. */
  start = () => {
    this.#autoUpdateActive = true;
    this.#scheduleTimers();
  };

  /** Control polling without pausing quote expiry. */
  setAutoRefreshEnabled(enabled: boolean) {
    if (enabled === this.#autoRefreshEnabled) return;
    this.#autoRefreshEnabled = enabled;
    this.#scheduleTimers();
  }

  /** Pause timers without discarding the active request or credentials. */
  stop = () => {
    this.#autoUpdateActive = false;
    this.#refreshToken++;
    this.#clearTimers();
    this.#setRefreshing(false);
  };

  /** Tear down pending work and listeners without changing shared credentials. */
  dispose = () => {
    this.#listeners.clear();
    this.#detachSourcesIfUnused();
    this.stop();
    this.#activeRequest = undefined;
    this.#confirmation = undefined;
    this.#quotes.invalidate();
    this.#active?.abort();
  };

  /** Request a live quote and keep it auto-updated while active. */
  quote = async (request: SwapRequest): Promise<SwapQuote | undefined> => {
    if (this.current().attempt?.status === "running") return undefined;

    this.#clearTimers();
    this.#activeRequest = request;
    this.#refreshToken++;
    this.#refreshing = false;
    this.#confirmation = undefined;
    this.#sync(true);

    await this.#quotes.getQuote(request);
    if (this.#activeRequest !== request) return undefined;

    const quoteState = this.#quotes.current();
    if (quoteState.status === "quoted" || quoteState.status === "error") {
      this.#scheduleTimers();
    }
    return quoteState.status === "quoted" ? quoteState.quote : undefined;
  };

  /** Clear the current quote, pending confirmation, and auto-refresh loop. */
  clearQuote = () => {
    this.#clearTimers();
    this.#activeRequest = undefined;
    this.#refreshToken++;
    this.#refreshing = false;
    this.#confirmation = undefined;
    this.#quotes.invalidate();
    this.#sync(true);
  };

  /** Create a human-review confirmation snapshot for the current valid quote. */
  confirm = (): Confirmation | undefined => {
    const state = this.current();
    if (!state.canConfirm || !state.activeQuote) return undefined;
    const confirmation = Object.freeze({
      accountId: state.accountId,
      quote: state.activeQuote,
    });
    this.#confirmation = confirmation;
    // Even a refresh already in flight cannot replace the terms under review.
    if (this.#refreshing) {
      this.#quotes.discardPending();
      this.#refreshToken++;
      this.#refreshing = false;
    }
    if (this.#refreshTimer !== undefined) {
      clearTimeout(this.#refreshTimer);
      this.#refreshTimer = undefined;
    }
    this.#sync(true);
    return confirmation;
  };

  /** Dismiss the pending confirmation and resume auto-refresh if active. */
  cancelConfirmation = () => {
    if (this.#confirmation) {
      this.#confirmation = undefined;
      this.#sync(true);
    }
    this.#scheduleTimers();
  };

  /** Execute a confirmed swap attempt once. */
  execute = async (confirmation?: Confirmation): Promise<boolean> => {
    const state = this.current();
    const target = confirmation ?? state.confirmation;
    if (!state.canExecute || !target || target !== state.confirmation) {
      return false;
    }

    const credentials: SigningCredentials = this.#signing.credentials();
    const active = new AbortController();
    this.#clearTimers();
    this.#activeRequest = undefined;
    this.#refreshToken++;
    this.#refreshing = false;
    this.#active = active;
    this.#used.add(target.quote);
    this.#confirmation = undefined;
    this.#attempt = { status: "running", transactions: [] };
    executingWallets.add(credentials.accountId);

    let transactions: readonly SwapTransaction[] = [];
    try {
      this.#sync(true);
      notifyWalletExecutionChanged();
      this.#attempt = await this.#client.executeQuotedSwap(
        target.quote,
        credentials,
        {
          signal: active.signal,
          onTransaction: (update) => {
            if (this.#active !== active) return;
            transactions = [
              ...transactions.filter(({ id }) => id !== update.id),
              update,
            ];
            this.#attempt = { status: "running", transactions };
            this.#sync(true);
          },
        },
      );
    } catch {
      const uncertain = transactions.some(
        ({ status }) => status === "submitting" || status === "unknown",
      );
      this.#attempt = {
        status: uncertain ? "unknown" : "failed",
        message: uncertain
          ? "Check HashScan before attempting another swap."
          : "Could not start the swap. Get a fresh quote.",
        transactions,
      };
    } finally {
      this.#active = undefined;
      executingWallets.delete(credentials.accountId);
      this.#sync(true);
      notifyWalletExecutionChanged();
    }
    return true;
  };

  setAccount = (accountId: string) => {
    this.#signing.update(accountId);
  };

  setKey = (key: string) => {
    this.#signing.update(this.#signing.current().accountId, key);
  };

  clearKey = () => {
    this.setKey("");
  };

  leavePage = () => {
    this.stop();
    this.#activeRequest = undefined;
    this.#active?.abort();
    if (this.#signing.current().hasKey) this.clearKey();
  };
}

export function createSwapSession(options?: SwapSessionOptions): SwapSession {
  return new SwapSession(options);
}
