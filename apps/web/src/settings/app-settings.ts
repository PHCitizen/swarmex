import {
  type CompletionSettings,
  CompletionSettingsStore,
  completionProviderUrl,
} from "../completion-settings/settings";
import { SigningSession } from "../swap-settings/signing-session";

// Keep using the existing record so previously saved provider settings still load.
export const settingsStorageKey = "swarmex.completion-settings.v1";
type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): SettingsStorage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function readSettings(storage?: SettingsStorage) {
  try {
    const stored = JSON.parse(storage?.getItem(settingsStorageKey) ?? "null");
    return {
      baseUrl: text(stored?.baseUrl),
      model: text(stored?.model),
      credentials:
        stored?.rememberCredentials === true
          ? {
              apiKey: text(stored.apiKey),
              accountId: text(stored.accountId),
              privateKey: text(stored.privateKey),
            }
          : undefined,
    };
  } catch {
    return { baseUrl: "", model: "", credentials: undefined };
  }
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export class AppSettings {
  readonly completion: CompletionSettingsStore;
  readonly signing = new SigningSession();
  #rememberCredentials: boolean;

  constructor(private readonly storage = browserStorage()) {
    const { baseUrl, model, credentials } = readSettings(storage);
    const provider = { baseUrl, model, apiKey: credentials?.apiKey ?? "" };
    try {
      provider.baseUrl = baseUrl ? completionProviderUrl(provider) : "";
    } catch {
      provider.baseUrl = "";
      provider.apiKey = "";
    }
    this.completion = new CompletionSettingsStore(provider);
    this.signing.update(credentials?.accountId ?? "", credentials?.privateKey);
    this.#rememberCredentials = credentials !== undefined;
  }

  get rememberCredentials() {
    return this.#rememberCredentials;
  }

  save(
    completion: CompletionSettings,
    accountId: string,
    privateKey: string,
    rememberCredentials: boolean,
  ) {
    const baseUrl = completion.baseUrl.trim()
      ? completionProviderUrl(completion)
      : "";
    const { model, apiKey } = completion;
    accountId = accountId.trim();
    privateKey = privateKey.trim();

    // Write all settings together before notifying either runtime consumer.
    if (!this.storage && (rememberCredentials || this.#rememberCredentials)) {
      throw new Error("Browser storage is unavailable.");
    }
    try {
      this.storage?.setItem(
        settingsStorageKey,
        JSON.stringify({
          baseUrl,
          model,
          ...(rememberCredentials && {
            rememberCredentials,
            apiKey,
            accountId,
            privateKey,
          }),
        }),
      );
    } catch {
      throw new Error("Could not save settings to browser storage.");
    }

    this.#rememberCredentials = rememberCredentials;
    this.completion.update({ baseUrl, model, apiKey });
    this.signing.update(accountId, privateKey);
  }

  /** Page exit scrubs the live signing key, even if the page is cached. */
  restoreSigningKey() {
    if (!this.#rememberCredentials) return;
    const { credentials } = readSettings(this.storage);
    const { accountId } = this.signing.current();
    if (credentials?.accountId === accountId) {
      this.signing.update(accountId, credentials.privateKey);
    }
  }
}
