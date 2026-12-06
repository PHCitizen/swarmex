type Draft = Readonly<{
  sourceDisplayName: string;
  sourceUrl: string;
  title: string;
}>;

type Preset = Readonly<{
  id: number;
  draft: Draft;
  sending: boolean;
  message: string;
}>;
type Snapshot = Readonly<{
  presets: readonly Preset[];
  storageWarning: string;
}>;
type PresetStorage = Pick<Storage, "getItem" | "setItem">;

const storageKey = "swarmex.news-presets.v1";
const emptyDraft: Draft = { sourceDisplayName: "", sourceUrl: "", title: "" };

function browserStorage(): PresetStorage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function isDraft(value: unknown): value is Draft {
  return (
    typeof value === "object" &&
    value !== null &&
    "sourceDisplayName" in value &&
    typeof value.sourceDisplayName === "string" &&
    "sourceUrl" in value &&
    typeof value.sourceUrl === "string" &&
    "title" in value &&
    typeof value.title === "string"
  );
}

function newPreset(id: number, draft: Draft): Preset {
  return { id, draft, sending: false, message: "" };
}

function submission({ draft, sending }: Preset): Draft | undefined {
  if (sending) return;
  const sourceDisplayName = draft.sourceDisplayName.trim();
  const sourceUrl = draft.sourceUrl.trim();
  const title = draft.title.trim();
  const parsed = URL.parse(sourceUrl);
  if (
    sourceDisplayName &&
    title &&
    /^https?:\/\//i.test(sourceUrl) &&
    parsed &&
    !parsed.username &&
    !parsed.password &&
    !sourceUrl.includes("#")
  ) {
    return { sourceDisplayName, sourceUrl, title };
  }
}

export function canSendPreset(preset: Preset): boolean {
  return submission(preset) !== undefined;
}

/** Browser-local News Preset drafts and their page state. */
export class NewsPresets {
  #nextId = 0;
  #snapshot: Snapshot;
  #listeners = new Set<() => void>();

  constructor(
    private readonly storage = browserStorage(),
    private readonly request: typeof fetch = (input, init) =>
      fetch(input, init),
  ) {
    try {
      const saved: unknown = JSON.parse(storage?.getItem(storageKey) ?? "[]");
      this.#snapshot = {
        presets: Array.isArray(saved)
          ? saved
              .filter(isDraft)
              .map((draft) => newPreset(this.#nextId++, draft))
          : [],
        storageWarning: storage ? "" : "Browser storage is unavailable.",
      };
    } catch {
      this.#snapshot = {
        presets: [],
        storageWarning: "Could not restore News Presets from browser storage.",
      };
    }
  }

  current = (): Snapshot => this.#snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  add(): number {
    const id = this.#nextId++;
    this.#save([...this.#snapshot.presets, newPreset(id, emptyDraft)]);
    return id;
  }

  edit(id: number, changes: Partial<Draft>): void {
    this.#save(
      this.#snapshot.presets.map((preset) =>
        preset.id === id
          ? { ...preset, draft: { ...preset.draft, ...changes } }
          : preset,
      ),
    );
  }

  delete(id: number): void {
    this.#save(this.#snapshot.presets.filter((preset) => preset.id !== id));
  }

  async send(id: number): Promise<void> {
    const preset = this.#snapshot.presets.find((preset) => preset.id === id);
    const draft = preset && submission(preset);
    if (!draft) return;

    this.#showSubmission(id, true, "Sending…");
    let message: string;
    try {
      const response = await this.request("/api/news/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Swarmex-Manual-News": "1",
        },
        body: JSON.stringify(draft),
      });
      if (response.status === 201) {
        message = "News Item saved.";
      } else if (response.status === 404) {
        message = "Manual submission is not enabled on this API.";
      } else {
        message = `The API did not confirm the save (HTTP ${response.status}).`;
      }
    } catch {
      message =
        "Could not confirm the save. Check the API before sending again.";
    }
    this.#showSubmission(id, false, message);
  }

  #showSubmission(id: number, sending: boolean, message: string): void {
    const { presets, storageWarning } = this.#snapshot;
    this.#publish({
      presets: presets.map((preset) =>
        preset.id === id ? { ...preset, sending, message } : preset,
      ),
      storageWarning,
    });
  }

  #save(presets: readonly Preset[]): void {
    let storageWarning = "";
    try {
      if (!this.storage) throw new Error("Browser storage is unavailable.");
      this.storage.setItem(
        storageKey,
        JSON.stringify(presets.map(({ draft }) => draft)),
      );
    } catch {
      storageWarning =
        "Could not save News Presets to browser storage. Changes may be lost on reload.";
    }
    this.#publish({ presets, storageWarning });
  }

  #publish(snapshot: Snapshot): void {
    this.#snapshot = snapshot;
    for (const listener of this.#listeners) listener();
  }
}
