import { createSaucerSwap, type SwapRequest } from "@swarmex/saucerswap";
import { SigningSession } from "../swap-settings/signing-session";
import {
  type Confirmation,
  type SwapClient,
  SwapSession,
  type SwapSessionOptions,
  type SwapSessionState,
} from "./swap-session";

export type SwapEntry = Readonly<{
  id: string;
  request: SwapRequest;
  state: SwapSessionState;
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
}>;

/** Page-local collection. Selection is for browsing; only execute can submit. */
export class SwapEntries {
  readonly #client: SwapClient;
  readonly #signing: SigningSession;
  readonly #quoteOptions: Pick<SwapSessionOptions, "now" | "autoRefreshMs">;
  readonly #entries = new Map<string, Entry>();
  readonly #listeners = new Set<() => void>();
  #selectedId?: string;
  #nextId = 0;
  #view: SwapEntriesView = { entries: [] };

  constructor(options: SwapSessionOptions = {}) {
    this.#client = options.client ?? createSaucerSwap({ network: "testnet" });
    this.#signing = options.signing ?? new SigningSession();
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
        : { id: entry.id, request: entry.request, state };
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
    this.#signing.clearKey();
    for (const { session } of this.#entries.values()) session.leavePage();
  };

  resume = () => {
    for (const { session } of this.#entries.values()) session.start();
  };

  dispose() {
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
