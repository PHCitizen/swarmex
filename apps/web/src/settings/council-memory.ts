import { isNumericTestnetAccountId } from "@swarmex/saucerswap";

export const tessMemoryStoragePrefix = "swarmex.council-memory.v1:tess:";

export type ReadonlyTessMemory = Readonly<{
  read: () => string | null;
}>;

export type MemoryStorage = Pick<Storage, "getItem" | "setItem"> &
  Partial<Pick<Storage, "removeItem">>;

export function writeStorageEntry(
  storage: MemoryStorage,
  key: string,
  value: string | null,
): void {
  if (value !== null) {
    storage.setItem(key, value);
  } else if (storage.removeItem) {
    storage.removeItem(key);
  } else {
    storage.setItem(key, "");
  }
}

export function tessMemoryStorageKey(accountId: string): string {
  return `${tessMemoryStoragePrefix}${accountId.trim()}`;
}

export function normalizeMemoryNote(note: unknown): string | null {
  if (typeof note !== "string") return null;
  const trimmed = note.trim();
  return trimmed ? trimmed : null;
}

/** Per-wallet backing store for Tess's user-managed recommendation notes. */
export class TessMemoryStore {
  readonly #fallback = new Map<string, string>();
  readonly #storage: MemoryStorage | undefined;

  constructor(storage?: MemoryStorage) {
    this.#storage = storage;
  }

  read(accountId: string): string | null {
    const normalized = accountId.trim();
    if (!isNumericTestnetAccountId(normalized)) return null;
    const key = tessMemoryStorageKey(normalized);
    try {
      const raw = this.#storage
        ? this.#storage.getItem(key)
        : (this.#fallback.get(key) ?? null);
      return normalizeMemoryNote(raw);
    } catch {
      return null;
    }
  }

  write(
    accountId: string,
    note: string,
  ): { key: string; previous: string | null } | undefined {
    const normalizedAccount = accountId.trim();
    if (!isNumericTestnetAccountId(normalizedAccount)) {
      throw new Error(
        "Select a valid Hedera testnet account ID (0.0.…) to save Tess's memory.",
      );
    }
    const normalizedNote = normalizeMemoryNote(note);
    const key = tessMemoryStorageKey(normalizedAccount);
    if (!this.#storage) {
      if (normalizedNote) this.#fallback.set(key, normalizedNote);
      else this.#fallback.delete(key);
      return undefined;
    }
    const previous = this.#storage.getItem(key);
    writeStorageEntry(this.#storage, key, normalizedNote);
    return { key, previous };
  }

  restore(entry: { key: string; previous: string | null }): void {
    if (!this.#storage) return;
    writeStorageEntry(this.#storage, entry.key, entry.previous);
  }
}
