import type { PaperOrder, Quote } from "./risk";
import { startingLimits } from "./risk";

export type PaperFill = Readonly<{
  orderId: string;
  signalId: string;
  ticker: string;
  quantity: number;
  price: number;
  at: number;
  mode: "paper";
}>;

/** No broker, signing session, credentials, network calls, or model tools. */
export class PaperExecutor {
  readonly #orders = new Map<string, PaperOrder>();
  readonly #fills = new Map<string, PaperFill>();
  #halted = false;

  halt(): void {
    this.#halted = true;
    this.#orders.clear();
  }

  submit(order: PaperOrder): void {
    if (this.#halted) throw new Error("Paper executor is halted.");
    if (this.#orders.has(order.id) || this.#fills.has(order.id))
      throw new Error("Duplicate paper order.");
    if (
      order.type !== "LIMIT" ||
      !Number.isFinite(order.quantity) ||
      order.quantity <= 0 ||
      !Number.isFinite(order.limit) ||
      order.limit <= 0
    )
      throw new Error("Invalid paper limit order.");
    this.#orders.set(order.id, structuredClone(order));
  }

  orders(): readonly PaperOrder[] {
    return [...this.#orders.values()].map((order) => structuredClone(order));
  }

  /** Explicit quote-driven simulation; submitting a proposal never invents a fill. */
  match(quote: Quote, now: number): readonly PaperFill[] {
    if (this.#halted) return [];
    if (
      !Number.isFinite(now) ||
      !Number.isFinite(quote.observedAt) ||
      quote.observedAt > now ||
      now - quote.observedAt > startingLimits.maxSnapshotAgeMs ||
      !Number.isFinite(quote.bid) ||
      !Number.isFinite(quote.ask) ||
      quote.bid <= 0 ||
      quote.ask < quote.bid
    )
      return [];
    const fills: PaperFill[] = [];
    for (const [id, order] of this.#orders) {
      if (now - order.createdAt > startingLimits.maxSignalAgeMs) {
        this.#orders.delete(id);
        continue;
      }
      if (order.ticker !== quote.ticker || quote.observedAt < order.createdAt)
        continue;
      const buy = order.action === "BUY" || order.action === "COVER";
      const price = buy ? quote.ask : quote.bid;
      if (buy ? price > order.limit : price < order.limit) continue;
      const fill: PaperFill = {
        orderId: id,
        signalId: order.signalId,
        ticker: order.ticker,
        quantity: order.quantity,
        price,
        at: now,
        mode: "paper",
      };
      this.#orders.delete(id);
      this.#fills.set(id, fill);
      fills.push(fill);
    }
    return fills;
  }
}
