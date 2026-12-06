import type { SwapQuote, SwapRequest } from "@swarmex/saucerswap";

export type QuoteState =
  | { status: "idle" | "loading" | "expired" }
  | { status: "quoted"; quote: SwapQuote }
  | { status: "error"; message: string };

export class SwapQuoteSession {
  #state: QuoteState = { status: "idle" };
  #revision = 0;
  #listeners = new Set<() => void>();

  constructor(
    private readonly quoteSwap: (request: SwapRequest) => Promise<SwapQuote>,
  ) {}

  current = (): QuoteState => this.#state;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #publish(state: QuoteState) {
    this.#state = state;
    for (const listener of this.#listeners) listener();
  }

  /** Ignore an in-flight response while retaining the visible quote. */
  discardPending() {
    this.#revision++;
  }

  invalidate() {
    this.discardPending();
    this.#publish({ status: "idle" });
  }

  /** Seed an already-fetched quote without triggering a network request. */
  seedQuote(quote: SwapQuote, now = Date.now()) {
    this.discardPending();
    const expiresAtMs = Date.parse(quote.expiresAt);
    this.#publish(
      Number.isFinite(expiresAtMs) && expiresAtMs > now
        ? { status: "quoted", quote }
        : { status: "expired" },
    );
  }

  async getQuote(request: SwapRequest, options: { background?: boolean } = {}) {
    const revision = ++this.#revision;
    if (!options.background || this.#state.status !== "quoted") {
      this.#publish({ status: "loading" });
    }
    try {
      const quote = await this.quoteSwap(request);
      if (revision === this.#revision)
        this.#publish({ status: "quoted", quote });
    } catch (error) {
      if (revision === this.#revision) {
        this.#publish({
          status: "error",
          message:
            error instanceof Error ? error.message : "Could not get a quote.",
        });
      }
    }
  }

  /** Expire the current quote, or return the delay until the next check. */
  refreshExpiry(now = Date.now()): number | undefined {
    if (this.#state.status !== "quoted") return;
    const remaining = Date.parse(this.#state.quote.expiresAt) - now;
    if (remaining > 0) return remaining;
    this.#publish({ status: "expired" });
  }
}
