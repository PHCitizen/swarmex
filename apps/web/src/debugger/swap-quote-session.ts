import type { SwapQuote, SwapRequest } from "@swarmex/saucerswap";

type QuoteState =
  | { status: "idle" | "loading" | "expired" }
  | { status: "quoted"; quote: SwapQuote }
  | { status: "error"; message: string };

export class SwapQuoteSession {
  #state: QuoteState = { status: "idle" };
  #revision = 0;

  constructor(
    private readonly quoteSwap: (request: SwapRequest) => Promise<SwapQuote>,
  ) {}

  get state(): QuoteState {
    return this.#state;
  }

  invalidate() {
    this.#revision++;
    this.#state = { status: "idle" };
  }

  async getQuote(request: SwapRequest) {
    const revision = ++this.#revision;
    this.#state = { status: "loading" };
    try {
      const quote = await this.quoteSwap(request);
      if (revision === this.#revision)
        this.#state = { status: "quoted", quote };
    } catch (error) {
      if (revision === this.#revision) {
        this.#state = {
          status: "error",
          message:
            error instanceof Error ? error.message : "Could not get a quote.",
        };
      }
    }
  }

  expire(now = Date.now()) {
    if (
      this.#state.status === "quoted" &&
      now >= Date.parse(this.#state.quote.expiresAt)
    ) {
      this.#state = { status: "expired" };
    }
  }
}
