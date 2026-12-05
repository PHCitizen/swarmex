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

  constructor(initial: CompletionSettings = defaultCompletionSettings) {
    this.#settings = initial;
  }

  current = (): CompletionSettings => {
    return this.#settings;
  };

  update(settings: CompletionSettings): void {
    this.#settings = settings;
    for (const listener of this.#listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
}
