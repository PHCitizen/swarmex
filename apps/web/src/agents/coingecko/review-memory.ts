type NoteStorage = Pick<Storage, "getItem" | "setItem">;
type NoteRequest = { operation: "read" } | { operation: "write"; note: string };

const prefix = "swarmex:review-memory:";
const maxNoteLength = 1000;

async function hashedKey(scope: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(scope),
  );
  return `${prefix}v2:${Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function openReviewMemory(
  agentId: string,
  accountId: string,
  assertCurrent: () => void,
  storage: () => NoteStorage = () => localStorage,
) {
  const scope = JSON.stringify([agentId, accountId]);
  const usable = (note: string | null): note is string =>
    note !== null &&
    note.length <= maxNoteLength &&
    !!note.trim() &&
    !note.includes(accountId);
  let key: Promise<string> | undefined;

  async function access<T>(
    use: (store: NoteStorage, key: string) => T,
    assertActive?: () => void,
  ): Promise<T> {
    const assertAllowed = () => {
      assertCurrent();
      assertActive?.();
    };
    assertAllowed();
    let store: NoteStorage;
    let name: string;
    try {
      key ??= hashedKey(scope);
      name = await key;
      assertAllowed();
      store = storage();
    } catch {
      assertAllowed();
      throw new Error("Browser review memory is unavailable.");
    }
    // No async work between the selection guard and localStorage operations.
    assertAllowed();
    try {
      return use(store, name);
    } catch {
      throw new Error("Browser review memory is unavailable.");
    }
  }

  return {
    scope,
    read: (assertActive?: () => void) =>
      access((store, name) => {
        const note = store.getItem(name);
        return { untrustedNote: usable(note) ? note : null };
      }, assertActive),
    async write(note: string, assertActive?: () => void) {
      assertCurrent();
      if (!usable(note))
        throw new Error(
          "Save only short review notes without account identifiers.",
        );
      await access(
        (store, name) => store.setItem(name, note.trim()),
        assertActive,
      );
    },
  };
}

export type ReviewMemory = ReturnType<typeof openReviewMemory>;

export function bindReviewMemoryHandler(
  memory: ReviewMemory,
  scope: string,
  assertActive?: () => void,
) {
  if (scope !== memory.scope)
    throw new Error("Review memory is not authorized.");
  return async (args: NoteRequest): Promise<string> => {
    if (args.operation === "read")
      return JSON.stringify(await memory.read(assertActive));
    await memory.write(args.note, assertActive);
    return "Review note saved.";
  };
}
