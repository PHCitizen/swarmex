import { isNumericTestnetAccountId } from "@swarmex/saucerswap";
import {
  type CompletionSettings,
  CompletionSettingsStore,
  completionProviderUrl,
} from "../completion-settings/settings";
import { SigningSession } from "../swap-settings/signing-session";
import {
  CouncilMemoryStore,
  type MemoryStorage,
  type ReadonlyCouncilMemory,
  writeStorageEntry,
} from "./council-memory";

// Keep using the existing record so previously saved provider settings still load.
export const settingsStorageKey = "swarmex.completion-settings.v1";
export const councilSettingsStorageKey = "swarmex.council-settings.v1";
export const autoSpendStoragePrefix = "swarmex.council-auto-spend.v1:";
export const defaultCouncilSleepSeconds = 30;
export const councilWalletDisclosure =
  "During an automatic Council meeting, the Portfolio Manager (Tess) may send your selected wallet’s supported testnet holdings and balances (HBAR, WHBAR, SAUCE, and testnet USDC), market quote details, and Tess’s recommendation notes for that wallet to the configured completion provider. The Risk Reviewer (Ward) may send the proposed pair and input amount, quote details, the share of the input-token balance used, and Ward’s review rules for that wallet, but not full holdings. The Council does not send account IDs or signing keys; do not put them in memory.";
type SettingsStorage = MemoryStorage;

export type CouncilSettings = Readonly<{
  sleepSeconds: number;
}>;

export type CouncilSettingsInput = Readonly<{
  sleepSeconds: number | string;
  tessMemory?: string;
  wardMemory?: string;
  autoSpend?: boolean;
}>;

export type AutoSpendPolicy = Readonly<{
  isEnabled: (accountId: string) => boolean;
  readWardRules: (accountId: string) => string | null;
  subscribe: (listener: () => void) => () => void;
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
  readonly #memory: CouncilMemoryStore;
  readonly #autoSpendFallback = new Set<string>();
  readonly #listeners = new Set<() => void>();
  readonly tessMemoryReader: ReadonlyCouncilMemory;
  readonly wardMemoryReader: ReadonlyCouncilMemory;
  readonly autoSpendPolicy: AutoSpendPolicy;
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
    this.#memory = new CouncilMemoryStore(storage);
    this.tessMemoryReader = Object.freeze({
      read: () => this.readTessMemory(this.signing.current().accountId),
    });
    this.wardMemoryReader = Object.freeze({
      read: () => this.readWardMemory(this.signing.current().accountId),
    });
    this.autoSpendPolicy = Object.freeze({
      isEnabled: (accountId: string) => this.isAutoSpendEnabled(accountId),
      readWardRules: (accountId: string) => this.readWardMemory(accountId),
      subscribe: (listener: () => void) => this.subscribe(listener),
    });
    this.#rememberCredentials = credentials !== undefined;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }

  isAutoSpendEnabled = (accountId: string): boolean => {
    const normalized = accountId.trim();
    if (!isNumericTestnetAccountId(normalized)) return false;
    if (!this.storage) return this.#autoSpendFallback.has(normalized);
    try {
      return (
        this.storage.getItem(`${autoSpendStoragePrefix}${normalized}`) ===
        "true"
      );
    } catch {
      return false;
    }
  };

  readTessMemory = (accountId: string): string | null => {
    return this.#memory.read("tess", accountId);
  };

  readWardMemory = (accountId: string): string | null => {
    return this.#memory.read("ward", accountId);
  };

  writeCouncilMemory = (
    role: "tess" | "ward",
    accountId: string,
    note: string,
  ): void => {
    if (this.signing.current().accountId !== accountId)
      throw new Error("The selected wallet changed. Try again.");
    this.#memory.write(role, accountId, note);
    this.#notify();
  };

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
    if (
      (council?.tessMemory !== undefined ||
        council?.wardMemory !== undefined ||
        council?.autoSpend === true) &&
      !isNumericTestnetAccountId(accountId)
    ) {
      throw new Error(
        "Select a valid Hedera testnet account ID (0.0.…) to save Council settings.",
      );
    }

    // Write all settings together before notifying runtime consumers.
    if (!this.storage && (rememberCredentials || this.#rememberCredentials)) {
      throw new Error("Browser storage is unavailable.");
    }
    const previousCompletion =
      this.storage?.getItem(settingsStorageKey) ?? null;
    const previousCouncil =
      council !== undefined
        ? (this.storage?.getItem(councilSettingsStorageKey) ?? null)
        : undefined;
    const savedMemory: { key: string; previous: string | null }[] = [];
    const previousAutoSpend =
      this.storage &&
      council?.autoSpend !== undefined &&
      isNumericTestnetAccountId(accountId)
        ? {
            key: `${autoSpendStoragePrefix}${accountId}`,
            previous: this.storage.getItem(
              `${autoSpendStoragePrefix}${accountId}`,
            ),
          }
        : undefined;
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
      for (const [role, note] of [
        ["tess", council?.tessMemory],
        ["ward", council?.wardMemory],
      ] as const) {
        if (note === undefined) continue;
        const entry = this.#memory.write(role, accountId, note);
        if (entry) savedMemory.push(entry);
      }
      if (
        council?.autoSpend !== undefined &&
        isNumericTestnetAccountId(accountId)
      ) {
        if (this.storage && previousAutoSpend) {
          writeStorageEntry(
            this.storage,
            previousAutoSpend.key,
            council.autoSpend ? "true" : null,
          );
        } else if (!this.storage) {
          if (council.autoSpend) this.#autoSpendFallback.add(accountId);
          else this.#autoSpendFallback.delete(accountId);
        }
      }
    } catch {
      try {
        if (this.storage && previousAutoSpend) {
          writeStorageEntry(
            this.storage,
            previousAutoSpend.key,
            previousAutoSpend.previous,
          );
        }
        for (const entry of savedMemory) this.#memory.restore(entry);
        if (this.storage && previousCouncil !== undefined) {
          writeStorageEntry(
            this.storage,
            councilSettingsStorageKey,
            previousCouncil,
          );
        }
        if (this.storage) {
          writeStorageEntry(
            this.storage,
            settingsStorageKey,
            previousCompletion,
          );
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
    this.#notify();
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
