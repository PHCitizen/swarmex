import type { Events } from "@swarmex/events";

export type MailboxItem = Omit<Extract<Events, { type: "news:item" }>, "type">;

/**
 * Unread queue owned by the Mailbox. Deliveries append to the tail; a batch
 * pickup drains everything at once, and a failed review restores the original
 * batch ahead of newer deliveries.
 */
export class Mailbox {
  #items: MailboxItem[] = [];

  get count(): number {
    return this.#items.length;
  }

  hasUnread(): boolean {
    return this.#items.length > 0;
  }

  append(item: MailboxItem): void {
    this.#items.push(item);
  }

  takeAll(): readonly MailboxItem[] {
    const batch = this.#items;
    this.#items = [];
    return batch;
  }

  prepend(items: readonly MailboxItem[]): void {
    if (items.length === 0) return;
    this.#items = [...items, ...this.#items];
  }
}
