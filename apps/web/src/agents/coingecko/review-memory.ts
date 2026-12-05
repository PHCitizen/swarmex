import {
  type ReviewMemoryToolHandler,
  reviewMemoryNoteMaxLength,
} from "../../agent-tools/review-memory";

type NoteStorage = Pick<Storage, "getItem" | "setItem">;

export function openReviewMemory(
  agentId: string,
  accountId: string,
  assertCurrent: () => void,
  storage: () => NoteStorage = () => localStorage,
) {
  const scope = JSON.stringify([agentId, accountId]);
  const usable = (note: string | null): note is string =>
    note !== null &&
    note.length <= reviewMemoryNoteMaxLength &&
    !!note.trim() &&
    !note.includes(accountId);

  const handle: ReviewMemoryToolHandler = async (boundScope, args) => {
    assertCurrent();
    if (boundScope !== scope)
      throw new Error("Review memory is not authorized.");
    const key = `swarmex:review-memory:v1:${scope}`;
    if (args.operation === "write" && !usable(args.note)) {
      throw new Error(
        "Save only short review notes without account identifiers.",
      );
    }
    let store: NoteStorage;
    try {
      store = storage();
    } catch {
      throw new Error("Browser review memory is unavailable.");
    }
    // A synchronous write after the guard leaves no window for a late commit.
    assertCurrent();
    try {
      if (args.operation === "read") {
        const note = store.getItem(key);
        return JSON.stringify({ untrustedNote: usable(note) ? note : null });
      }
      store.setItem(key, args.note.trim());
      return "Review note saved.";
    } catch {
      throw new Error("Browser review memory is unavailable.");
    }
  };

  return { scope, handle };
}

export type ReviewMemory = ReturnType<typeof openReviewMemory>;
