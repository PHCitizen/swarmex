import type {
  createSaucerSwap,
  SigningCredentials,
  SwapOutcome,
  SwapQuote,
  SwapTransaction,
} from "@swarmex/saucerswap";

type Execute = ReturnType<typeof createSaucerSwap>["executeQuotedSwap"];

type Confirmation = Readonly<{ accountId: string; quote: SwapQuote }>;

type Attempt =
  | SwapOutcome
  | Readonly<{
      status: "running";
      transactions: readonly SwapTransaction[];
    }>;

type ManualSwapView = Readonly<{
  accountId: string;
  hasKey: boolean;
  confirmation?: Confirmation;
  attempt?: Attempt;
}>;

export class ManualSwapSession {
  #view: ManualSwapView = { accountId: "", hasKey: false };
  #key = "";
  #active?: AbortController;
  #used = new WeakSet<SwapQuote>();
  #listeners = new Set<() => void>();

  constructor(
    private readonly currentQuote: () => SwapQuote | undefined,
    private readonly execute: Execute,
    private readonly now = Date.now,
  ) {}

  current = () => this.#view;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #update(change: Partial<ManualSwapView>) {
    this.#view = { ...this.#view, ...change };
    for (const listener of this.#listeners) listener();
  }

  setAccount(accountId: string) {
    this.#update({ accountId: accountId.trim(), confirmation: undefined });
  }

  setKey(key: string) {
    this.#key = key.trim();
    this.#update({ hasKey: this.#key.length > 0, confirmation: undefined });
  }

  leavePage() {
    this.setKey("");
    this.#active?.abort();
  }

  canReview(quote: SwapQuote | undefined): quote is SwapQuote {
    return (
      !!quote &&
      this.now() < Date.parse(quote.expiresAt) &&
      !this.#used.has(quote) &&
      !this.#active &&
      this.#view.hasKey &&
      /^0\.0\.[1-9]\d{0,18}$/.test(this.#view.accountId)
    );
  }

  review(): Confirmation | undefined {
    const quote = this.currentQuote();
    if (!this.canReview(quote)) return;
    const confirmation = Object.freeze({
      accountId: this.#view.accountId,
      quote,
    });
    this.#update({ confirmation });
    return confirmation;
  }

  async confirm(confirmation: Confirmation | undefined): Promise<boolean> {
    const quote = this.currentQuote();
    if (
      !confirmation ||
      confirmation !== this.#view.confirmation ||
      confirmation.quote !== quote ||
      !this.canReview(quote)
    )
      return false;

    const credentials: SigningCredentials = {
      accountId: confirmation.accountId,
      privateKey: this.#key,
    };
    const active = new AbortController();
    this.#active = active;
    this.#used.add(quote);
    this.#update({
      confirmation: undefined,
      attempt: { status: "running", transactions: [] },
    });
    let transactions: readonly SwapTransaction[] = [];
    try {
      const outcome = await this.execute(quote, credentials, {
        signal: active.signal,
        onTransaction: (update) => {
          if (this.#active !== active) return;
          transactions = [
            ...transactions.filter(({ id }) => id !== update.id),
            update,
          ];
          this.#update({ attempt: { status: "running", transactions } });
        },
      });
      this.#active = undefined;
      this.#update({ attempt: outcome });
    } catch {
      this.#active = undefined;
      const uncertain = transactions.some(
        ({ status }) => status === "submitting" || status === "unknown",
      );
      this.#update({
        attempt: {
          status: uncertain ? "unknown" : "failed",
          message: uncertain
            ? "Check HashScan before attempting another swap."
            : "Could not start the swap. Get a fresh quote.",
          transactions,
        },
      });
    }
    return true;
  }
}
