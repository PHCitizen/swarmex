export type SigningSessionView = Readonly<{
  accountId: string;
  hasKey: boolean;
}>;

/** Page-local credentials. Public snapshots never contain the private key. */
export class SigningSession {
  #view: SigningSessionView = { accountId: "", hasKey: false };
  #key = "";
  #listeners = new Set<() => void>();

  current = () => this.#view;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  update(accountId: string, privateKey?: string) {
    if (privateKey !== undefined) this.#key = privateKey.trim();
    this.#view = { accountId: accountId.trim(), hasKey: this.#key.length > 0 };
    for (const listener of this.#listeners) listener();
  }

  clearKey() {
    this.update(this.#view.accountId, "");
  }

  credentials() {
    return { accountId: this.#view.accountId, privateKey: this.#key };
  }
}
