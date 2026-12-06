export type JournalEntry = Readonly<{
  at: number;
  signalId: string;
  kind:
    | "input"
    | "request"
    | "output"
    | "decision"
    | "order"
    | "fill"
    | "halt"
    | "error"
    | "broker"
    | "confirmation"
    | "approval"
    | "settings"
    | "resume";
  // Broker transactions include their complete next state and audit events.
  data: unknown;
}>;

export type CouncilJournal = Readonly<{
  append(entry: JournalEntry): void;
  entries(): readonly JournalEntry[];
  flush?(): Promise<void>;
  close?(): void;
}>;

const storageKey = "swarmex:ai-council:journal:v1";

/** Synchronous durable writes: quota/storage failures must stop the council. */
export function createCouncilJournal(
  storage: Pick<Storage, "getItem" | "setItem">,
): CouncilJournal {
  let raw = storage.getItem(storageKey);
  const entries: JournalEntry[] = raw === null ? [] : JSON.parse(raw);
  const kinds = new Set([
    "input",
    "request",
    "output",
    "decision",
    "order",
    "fill",
    "halt",
    "error",
    "broker",
    "confirmation",
    "approval",
    "settings",
    "resume",
  ]);
  if (
    !Array.isArray(entries) ||
    entries.some(
      (entry) =>
        !entry ||
        !Number.isFinite(entry.at) ||
        typeof entry.signalId !== "string" ||
        !kinds.has(entry.kind) ||
        !Object.hasOwn(entry, "data"),
    )
  )
    throw new Error(
      "Council journal is invalid; export or repair it before restarting.",
    );
  return {
    append(entry) {
      if (storage.getItem(storageKey) !== raw)
        throw new Error("Council journal changed in another session.");
      const copy = structuredClone(entry);
      const next = JSON.stringify([...entries, copy]);
      storage.setItem(storageKey, next);
      raw = next;
      entries.push(copy);
    },
    entries: () => structuredClone(entries),
  };
}

/** IndexedDB keeps months of records outside localStorage's small quota.
 * The app holds a Web Lock for the entire account lifetime. Call flush before
 * model requests/approval and after account mutations; transaction failure halts.
 */
export async function openCouncilJournal(): Promise<CouncilJournal> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("swarmex:ai-council:journal:v2", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("entries", { autoIncrement: true });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
    open.onblocked = () =>
      reject(new Error("Council journal upgrade is blocked by another tab."));
  });
  const entries = await new Promise<JournalEntry[]>((resolve, reject) => {
    const transaction = database.transaction("entries", "readonly");
    const request = transaction.objectStore("entries").getAll();
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  let queue: Promise<void> = Promise.resolve();
  let failure: unknown;
  let closed = false;
  const journal: CouncilJournal = {
    append(entry) {
      if (closed || failure) throw new Error("Council journal is unavailable.");
      const copy = structuredClone(entry);
      entries.push(copy);
      queue = queue
        .then(
          () =>
            new Promise<void>((resolve, reject) => {
              if (failure) {
                reject(failure);
                return;
              }
              const transaction = database.transaction("entries", "readwrite", {
                durability: "strict",
              });
              transaction.objectStore("entries").add(copy);
              transaction.oncomplete = () => resolve();
              transaction.onabort = () =>
                reject(
                  transaction.error ??
                    new Error("Journal transaction aborted."),
                );
              transaction.onerror = () => reject(transaction.error);
            }),
        )
        .catch((error) => {
          failure = error;
        });
    },
    entries: () => structuredClone(entries),
    async flush() {
      await queue;
      if (failure) throw new Error("Council journal persistence failed.");
    },
    close() {
      closed = true;
      void queue.finally(() => database.close());
    },
  };
  if (!entries.length) {
    try {
      const legacy = createCouncilJournal(localStorage).entries();
      for (const entry of legacy) journal.append(entry);
      await journal.flush?.();
    } catch {
      journal.close?.();
      throw new Error("Could not import the existing council journal.");
    }
  }
  return journal;
}
