/** One road reservation per round trip, shared by news and market deliveries.
 * Waiting vehicles stay inside their provider building, in arrival order.
 */
export class DeliveryTraffic {
  readonly #queue: symbol[] = [];

  reserve() {
    const ticket = Symbol();
    this.#queue.push(ticket);
    return {
      isActive: () => this.#queue[0] === ticket,
      release: () => {
        const index = this.#queue.indexOf(ticket);
        if (index >= 0) this.#queue.splice(index, 1);
      },
    };
  }
}
