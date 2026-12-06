import {
  type CompletionSettings,
  CompletionSettingsStore,
  completionProviderUrl,
} from "../completion-settings/settings";
import { SigningSession } from "../swap-settings/signing-session";

// Keep using the existing record so previously saved provider settings still load.
export const settingsStorageKey = "swarmex.completion-settings.v1";
export const councilSettingsStorageKey = "swarmex.council-settings.v1";
export const defaultCouncilSleepSeconds = 30;
export const councilWalletDisclosure =
  "During an automatic Council meeting, the Portfolio Manager (Tess) may send your selected wallet’s supported testnet holdings and balances (HBAR, WHBAR, SAUCE, and testnet USDC) and market quote details to the configured model provider. Account IDs and signing keys are never sent.";
type SettingsStorage = Pick<Storage, "getItem" | "setItem"> &
  Partial<Pick<Storage, "removeItem">>;

export type CouncilSettings = Readonly<{
  sleepSeconds: number;
}>;

export type CouncilSettingsInput = Readonly<{
  sleepSeconds: number | string;
}>;

/** Reactive store for Council runtime settings such as Mira's sleep duration. */
export class CouncilSettingsStore {
  #settings: CouncilSettings;
  readonly #listeners = new Set<() => void>();

  constructor(
    initial: CouncilSettings = { sleepSeconds: defaultCouncilSleepSeconds },
  ) {
    this.#settings = initial;
  }

  current = (): CouncilSettings => {
    return this.#settings;
  };

  update(settings: CouncilSettings): void {
    this.#settings = settings;
    for (const listener of this.#listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
}

function browserStorage(): SettingsStorage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function isValidSleepSeconds(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function normalizeSleepSeconds(value: number): number {
  return value === 0 ? 0 : value;
}

function parseSleepSeconds(value: number | string): number {
  const numeric =
    typeof value === "string"
      ? value.trim()
        ? Number(value.trim())
        : Number.NaN
      : value;
  if (!isValidSleepSeconds(numeric)) {
    throw new Error("Enter a non-negative sleep duration in seconds.");
  }
  return normalizeSleepSeconds(numeric);
}

function readCouncilSettings(storage?: SettingsStorage): CouncilSettings {
  try {
    const stored = JSON.parse(
      storage?.getItem(councilSettingsStorageKey) ?? "null",
    );
    return {
      sleepSeconds: isValidSleepSeconds(stored?.sleepSeconds)
        ? normalizeSleepSeconds(stored.sleepSeconds)
        : defaultCouncilSleepSeconds,
    };
  } catch {
    return { sleepSeconds: defaultCouncilSleepSeconds };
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
  readonly council: CouncilSettingsStore;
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
    this.council = new CouncilSettingsStore(readCouncilSettings(storage));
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
    council?: CouncilSettingsInput,
  ) {
    const baseUrl = completion.baseUrl.trim()
      ? completionProviderUrl(completion)
      : "";
    const { model, apiKey } = completion;
    accountId = accountId.trim();
    privateKey = privateKey.trim();
    const nextCouncil: CouncilSettings =
      council !== undefined
        ? { sleepSeconds: parseSleepSeconds(council.sleepSeconds) }
        : this.council.current();

    // Write all settings together before notifying runtime consumers.
    if (!this.storage && (rememberCredentials || this.#rememberCredentials)) {
      throw new Error("Browser storage is unavailable.");
    }
    const previousCompletion =
      this.storage?.getItem(settingsStorageKey) ?? null;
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
      if (council !== undefined) {
        this.storage?.setItem(
          councilSettingsStorageKey,
          JSON.stringify(nextCouncil),
        );
      }
    } catch {
      try {
        if (previousCompletion !== null) {
          this.storage?.setItem(settingsStorageKey, previousCompletion);
        } else {
          this.storage?.removeItem?.(settingsStorageKey);
        }
      } catch {
        // Best-effort rollback when storage itself is failing.
      }
      throw new Error("Could not save settings to browser storage.");
    }

    this.#rememberCredentials = rememberCredentials;
    this.completion.update({ baseUrl, model, apiKey });
    this.signing.update(accountId, privateKey);
    this.council.update(nextCouncil);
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
