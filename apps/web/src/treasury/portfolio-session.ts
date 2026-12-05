import {
  type Portfolio,
  type PortfolioDetails,
  readPortfolioDetails,
  type TokenHolding,
} from "./portfolio";

export type PortfolioView = Readonly<{
  accountId: string;
  status: "empty" | "loading" | "ready" | "error";
  portfolio?: Portfolio;
  holdings?: readonly TokenHolding[];
  error?: string;
}>;

export class PortfolioSession {
  #view: PortfolioView = { accountId: "", status: "empty" };
  #listeners = new Set<() => void>();
  #pending?: AbortController;

  constructor(
    private readonly read: (
      accountId: string,
      signal: AbortSignal,
    ) => Promise<Portfolio | PortfolioDetails> = readPortfolioDetails,
  ) {}

  current = () => this.#view;
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #publish(view: PortfolioView) {
    this.#view = view;
    for (const listener of this.#listeners) listener();
  }

  async load(accountId: string) {
    this.#pending?.abort();
    const pending = new AbortController();
    this.#pending = pending;
    this.#publish({ accountId, status: accountId ? "loading" : "empty" });
    if (!accountId) return;
    try {
      const result = await this.read(accountId, pending.signal);
      if (!pending.signal.aborted) {
        if ("portfolio" in result) {
          this.#publish({
            accountId,
            status: "ready",
            portfolio: result.portfolio,
            holdings: result.holdings,
          });
        } else {
          this.#publish({ accountId, status: "ready", portfolio: result });
        }
      }
    } catch (error) {
      if (!pending.signal.aborted) {
        this.#publish({
          accountId,
          status: "error",
          error:
            error instanceof Error ? error.message : "Balance unavailable.",
        });
      }
    }
  }

  cancel() {
    this.#pending?.abort();
  }
}
