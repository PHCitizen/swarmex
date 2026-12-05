export const completionSettingsStorageKey = "swarmex.completion-settings.v1";

export type CompletionSettings = Readonly<{
  baseUrl: string;
  model: string;
  apiKey: string;
}>;

export const defaultCompletionSettings: CompletionSettings = {
  baseUrl: "",
  model: "",
  apiKey: "",
};

type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

function text(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

export function loadCompletionSettings(
  storage: SettingsStorage | undefined = globalThis.localStorage,
): CompletionSettings {
  if (!storage) return defaultCompletionSettings;

  try {
    const stored = JSON.parse(
      storage.getItem(completionSettingsStorageKey) ?? "null",
    ) as Record<string, unknown> | null;
    if (!stored || typeof stored !== "object") return defaultCompletionSettings;

    const baseUrl = text(stored.baseUrl, "");
    return {
      baseUrl: parseProviderUrl(baseUrl)?.href.replace(/\/+$/, "") ?? "",
      model: text(stored.model, defaultCompletionSettings.model),
      // The key is intentionally never loaded back from persistent storage.
      apiKey: "",
    };
  } catch {
    return defaultCompletionSettings;
  }
}

export function saveCompletionSettings(
  settings: CompletionSettings,
  storage: SettingsStorage | undefined = globalThis.localStorage,
): void {
  if (!storage) return;
  storage.setItem(
    completionSettingsStorageKey,
    JSON.stringify({
      baseUrl: settings.baseUrl,
      model: settings.model,
    }),
  );
}

function parseProviderUrl(input: string): URL | null {
  const value = input.trim();
  if (!/^https?:\/\/[^/]+/i.test(value) || /[\s\\?#]/.test(value)) return null;

  try {
    const url = new URL(value);
    return url.username || url.password || url.port === "0" ? null : url;
  } catch {
    return null;
  }
}

export function completionProviderUrl(settings: CompletionSettings): string {
  const url = parseProviderUrl(settings.baseUrl);
  if (!url) {
    throw new Error(
      "Enter an HTTP or HTTPS API base URL without credentials, a query, or a fragment.",
    );
  }
  return url.href.replace(/\/+$/, "");
}

export function isRemoteHttp(settings: CompletionSettings): boolean {
  const url = parseProviderUrl(settings.baseUrl);
  return (
    url?.protocol === "http:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  );
}

export function isCompleteSettings(settings: CompletionSettings): boolean {
  return Boolean(
    settings.baseUrl.trim() && settings.model.trim() && settings.apiKey.trim(),
  );
}

export class CompletionSettingsStore {
  #settings: CompletionSettings;
  readonly #listeners = new Set<() => void>();

  constructor(
    initial: CompletionSettings = loadCompletionSettings(),
    private readonly storage:
      | SettingsStorage
      | undefined = globalThis.localStorage,
  ) {
    this.#settings = initial;
  }

  current = (): CompletionSettings => {
    return this.#settings;
  };

  update(settings: CompletionSettings): void {
    const baseUrl = settings.baseUrl.trim()
      ? completionProviderUrl(settings)
      : "";
    const next = { ...settings, baseUrl };
    saveCompletionSettings(next, this.storage);
    this.#settings = next;
    for (const listener of this.#listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
}
