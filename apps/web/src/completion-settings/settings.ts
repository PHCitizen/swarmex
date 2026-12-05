export const completionSettingsStorageKey = "swarmex.completion-settings.v1";

export type CompletionProtocol = "http" | "https";

export type CompletionSettings = Readonly<{
  protocol: CompletionProtocol;
  host: string;
  port: string;
  basePath: string;
  model: string;
  apiKey: string;
}>;

export const defaultCompletionSettings: CompletionSettings = {
  protocol: "https",
  host: "",
  port: "",
  basePath: "/v1",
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

    return {
      protocol: stored.protocol === "http" ? "http" : "https",
      host: text(stored.host, defaultCompletionSettings.host),
      port: text(stored.port, defaultCompletionSettings.port),
      basePath: text(stored.basePath, defaultCompletionSettings.basePath),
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
      protocol: settings.protocol,
      host: settings.host,
      port: settings.port,
      basePath: settings.basePath,
      model: settings.model,
    }),
  );
}

export function completionProviderUrl(settings: CompletionSettings): string {
  const host = settings.host.trim();
  const bracketed = host.startsWith("[") && host.endsWith("]");
  if (
    !host ||
    /[\s/@?#]/.test(host) ||
    host.includes("://") ||
    host.endsWith(":") ||
    (!bracketed && host.includes(":"))
  ) {
    throw new Error("Enter a provider host without a scheme or path.");
  }

  let port = "";
  if (settings.port.trim()) {
    const value = Number(settings.port);
    if (!Number.isInteger(value) || value < 1 || value > 65_535) {
      throw new Error("Enter a port between 1 and 65535.");
    }
    port = `:${value}`;
  }

  const basePath = settings.basePath.trim();
  if (!basePath.startsWith("/") || /[?#\s]/.test(basePath)) {
    throw new Error("Enter an API base path such as /v1.");
  }

  const url = new URL(`${settings.protocol}://${host}${port}${basePath}`);
  if (
    url.protocol !== `${settings.protocol}:` ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Enter a valid provider URL.");
  }

  return url.href.replace(/\/+$/, "");
}

export function isRemoteHttp(settings: CompletionSettings): boolean {
  if (settings.protocol !== "http") return false;
  const host = settings.host
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "");
  return host !== "localhost" && host !== "127.0.0.1" && host !== "::1";
}

export function isCompleteSettings(settings: CompletionSettings): boolean {
  return Boolean(
    settings.host.trim() && settings.model.trim() && settings.apiKey.trim(),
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
    this.#settings = { ...settings };
    saveCompletionSettings(this.#settings, this.storage);
    for (const listener of this.#listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
}
