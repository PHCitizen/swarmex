import { expect, test } from "@playwright/test";
import {
  type CompletionSettings,
  CompletionSettingsStore,
  completionProviderUrl,
  defaultCompletionSettings,
  isRemoteHttp,
} from "../src/completion-settings/settings";
import { AppSettings, settingsStorageKey } from "../src/settings/app-settings";

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

const settings: CompletionSettings = {
  baseUrl: "https://api.example.com:8443/v1",
  model: "example-model",
  apiKey: "super-secret-key",
};

test("keeps credentials in memory unless remembering is enabled", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);
  app.save(settings, "0.0.42", "test-signing-key", false);

  expect(app.completion.current()).toEqual(settings);
  expect(app.signing.credentials()).toEqual({
    accountId: "0.0.42",
    privateKey: "test-signing-key",
  });
  expect(JSON.parse(storage.getItem(settingsStorageKey) ?? "null")).toEqual({
    baseUrl: settings.baseUrl,
    model: settings.model,
  });

  const reloaded = new AppSettings(storage);
  expect(reloaded.rememberCredentials).toBe(false);
  expect(reloaded.completion.current()).toEqual({ ...settings, apiKey: "" });
  expect(reloaded.signing.credentials()).toEqual({
    accountId: "",
    privateKey: "",
  });
});

test("remembers all three credentials and removes them from storage on opt-out", () => {
  const storage = memoryStorage();
  new AppSettings(storage).save(
    settings,
    " 0.0.42 ",
    " test-signing-key ",
    true,
  );

  const reloaded = new AppSettings(storage);
  expect(reloaded.rememberCredentials).toBe(true);
  expect(reloaded.completion.current()).toEqual(settings);
  expect(reloaded.signing.credentials()).toEqual({
    accountId: "0.0.42",
    privateKey: "test-signing-key",
  });
  expect(reloaded.signing.current()).toEqual({
    accountId: "0.0.42",
    hasKey: true,
  });

  reloaded.save(settings, "0.0.42", "test-signing-key", false);
  expect(reloaded.signing.credentials().privateKey).toBe("test-signing-key");
  expect(JSON.parse(storage.getItem(settingsStorageKey) ?? "null")).toEqual({
    baseUrl: settings.baseUrl,
    model: settings.model,
  });
});

test("scrubbing the live signing key keeps the remembered key, but saving a blank one clears it", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);
  app.save(settings, "0.0.42", "test-signing-key", true);
  app.signing.clearKey();
  expect(app.signing.current().hasKey).toBe(false);
  app.restoreSigningKey();
  expect(app.signing.credentials().privateKey).toBe("test-signing-key");

  app.save(settings, "0.0.42", "", true);
  expect(new AppSettings(storage).signing.current()).toEqual({
    accountId: "0.0.42",
    hasKey: false,
  });
});

test("loads defaults from missing or malformed storage", () => {
  for (const storage of [
    memoryStorage(),
    memoryStorage({ [settingsStorageKey]: "{" }),
  ]) {
    const app = new AppSettings(storage);
    expect(app.completion.current()).toEqual(defaultCompletionSettings);
    expect(app.rememberCredentials).toBe(false);
  }
});

test("requires re-entering the base URL when only split fields were saved", () => {
  const storage = memoryStorage({
    [settingsStorageKey]: JSON.stringify({
      apiKey: "ignore-without-opt-in",
      protocol: "http",
      host: "localhost",
      port: "11434",
      basePath: "/v1",
      model: "local-model",
    }),
  });
  expect(new AppSettings(storage).completion.current()).toEqual({
    baseUrl: "",
    model: "local-model",
    apiKey: "",
  });
});

test("normalizes a pasted API base URL while preserving its port and path", () => {
  expect(
    completionProviderUrl({
      ...settings,
      baseUrl: " https://api.example.com:8443/openai/v1/ ",
    }),
  ).toBe("https://api.example.com:8443/openai/v1");
});

test("rejects invalid base URLs before writing settings", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);
  for (const baseUrl of [
    "api.example.com/v1",
    "https:///v1",
    "ftp://api.example.com/v1",
    "https://api.example.com:0/v1",
    "https://api.example.com:65536/v1",
    "https://user:secret@api.example.com/v1",
    "https://api.example.com/v1?key=secret",
    "https://api.example.com/v1#fragment",
  ]) {
    expect(() =>
      app.save({ ...settings, baseUrl }, "0.0.42", "secret", true),
    ).toThrow();
  }
  expect(app.completion.current()).toEqual(defaultCompletionSettings);
  expect(app.signing.current()).toEqual({ accountId: "", hasKey: false });
  expect(storage.values.size).toBe(0);
});

test("warns only for remote HTTP providers", () => {
  expect(
    isRemoteHttp({ ...settings, baseUrl: "http://api.example.com/v1" }),
  ).toBe(true);
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    expect(
      isRemoteHttp({ ...settings, baseUrl: `http://${host}:11434/v1` }),
    ).toBe(false);
  }
  expect(isRemoteHttp(settings)).toBe(false);
  expect(isRemoteHttp(defaultCompletionSettings)).toBe(false);
});
test("settings callbacks remain usable when passed directly to an external store consumer", () => {
  const store = new CompletionSettingsStore();
  const { current, subscribe } = store;
  let changes = 0;
  const stop = subscribe(() => {
    changes++;
  });
  expect(current()).toEqual(defaultCompletionSettings);
  store.update({ ...defaultCompletionSettings, model: "council-model" });
  expect(current().model).toBe("council-model");
  expect(changes).toBe(1);
  stop();
  store.update(defaultCompletionSettings);
  expect(changes).toBe(1);
});

function failingStorage(failOnPrefix: string) {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key.startsWith(failOnPrefix)) {
        throw new Error("QuotaExceededError");
      }
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

test("rolls back completion storage when writing council settings fails", () => {
  const storage = failingStorage("swarmex.council-settings.v1");
  const app = new AppSettings(storage);
  expect(() =>
    app.save(settings, "0.0.42", "secret", false, { sleepSeconds: 15 }),
  ).toThrow(/Could not save settings/);
  expect(storage.values.size).toBe(0);
  expect(app.council.current()).toEqual({ sleepSeconds: 30 });
  expect(app.completion.current()).toEqual(defaultCompletionSettings);
});

test("defaults the News Reader post-Council sleep duration to 30 seconds and persists valid updates including zero", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);
  expect(app.council.current()).toEqual({ sleepSeconds: 30 });

  app.save(settings, "0.0.42", "secret", false, { sleepSeconds: 0 });
  expect(app.council.current()).toEqual({ sleepSeconds: 0 });
  expect(new AppSettings(storage).council.current()).toEqual({
    sleepSeconds: 0,
  });

  app.save(settings, "0.0.42", "secret", false, { sleepSeconds: "12.5" });
  expect(app.council.current()).toEqual({ sleepSeconds: 12.5 });
  expect(new AppSettings(storage).council.current()).toEqual({
    sleepSeconds: 12.5,
  });
});

test("rejects negative, blank, or non-finite sleep durations before writing settings", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);
  for (const sleepSeconds of [
    -1,
    -0.1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    "",
    "   ",
    "-5",
    "abc",
  ]) {
    expect(() =>
      app.save(settings, "0.0.42", "secret", false, { sleepSeconds }),
    ).toThrow(/non-negative/i);
  }
  expect(app.council.current()).toEqual({ sleepSeconds: 30 });
  expect(app.completion.current()).toEqual(defaultCompletionSettings);
  expect(storage.values.size).toBe(0);
});

test("falls back to 30 seconds when stored council settings are malformed or invalid", () => {
  for (const raw of [
    "{",
    JSON.stringify({ sleepSeconds: -5 }),
    JSON.stringify({ sleepSeconds: "30" }),
    JSON.stringify({ sleepSeconds: null }),
  ]) {
    const app = new AppSettings(
      memoryStorage({ "swarmex.council-settings.v1": raw }),
    );
    expect(app.council.current()).toEqual({ sleepSeconds: 30 });
  }
});

test("scopes Tess memory per wallet without copying across or exposing write capability on the reader", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);

  expect(app.readTessMemory("0.0.1")).toBeNull();
  expect(app.readTessMemory("")).toBeNull();

  app.save(settings, "0.0.1", "secret", false, {
    sleepSeconds: 30,
    tessMemory: "  Prefer USDC; allow 0.0.15 HBAR test size.  ",
  });
  app.save(settings, "0.0.99", "secret", false, {
    sleepSeconds: 30,
    tessMemory: "Use SAUCE first on dips.",
  });

  expect(app.readTessMemory("0.0.1")).toBe(
    "Prefer USDC; allow 0.0.15 HBAR test size.",
  );
  expect(app.readTessMemory("0.0.99")).toBe("Use SAUCE first on dips.");
  expect(app.readTessMemory("0.0.777")).toBeNull();

  const reloaded = new AppSettings(storage);
  expect(reloaded.readTessMemory("0.0.1")).toBe(
    "Prefer USDC; allow 0.0.15 HBAR test size.",
  );
  expect(reloaded.readTessMemory("0.0.99")).toBe("Use SAUCE first on dips.");

  const reader = reloaded.tessMemoryReader;
  expect(Object.isFrozen(reader)).toBe(true);
  expect(Object.keys(reader)).toEqual(["read"]);
  expect(reader.read()).toBeNull();

  reloaded.signing.update("0.0.1");
  expect(reader.read()).toBe("Prefer USDC; allow 0.0.15 HBAR test size.");

  reloaded.signing.update("0.0.99");
  expect(reader.read()).toBe("Use SAUCE first on dips.");

  reloaded.save(settings, "0.0.1", "secret", false, {
    sleepSeconds: 30,
    tessMemory: "   ",
  });
  expect(reloaded.readTessMemory("0.0.1")).toBeNull();
  expect(reloaded.readTessMemory("0.0.99")).toBe("Use SAUCE first on dips.");
});

test("scopes Ward's read-only rules independently from Tess's notes and other wallets", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);
  app.save(settings, "0.0.1", "secret", false, {
    sleepSeconds: 30,
    tessMemory: "Prefer USDC.",
    wardMemory: " Flag sales above half the balance. ",
  });
  app.save(settings, "0.0.99", "secret", false, { sleepSeconds: 30 });
  expect(app.wardMemoryReader.read()).toBeNull();
  app.save(settings, "0.0.99", "secret", false, {
    sleepSeconds: 30,
    wardMemory: "Flag every SAUCE sale.",
  });

  const reloaded = new AppSettings(storage);
  expect(reloaded.readWardMemory("0.0.1")).toBe(
    "Flag sales above half the balance.",
  );
  expect("write" in reloaded.wardMemoryReader).toBe(false);
  reloaded.signing.update("0.0.99");
  expect(reloaded.wardMemoryReader.read()).toBe("Flag every SAUCE sale.");
  reloaded.signing.update("0.0.1");
  expect(reloaded.wardMemoryReader.read()).toBe(
    "Flag sales above half the balance.",
  );
  expect(reloaded.tessMemoryReader.read()).toBe("Prefer USDC.");

  reloaded.save(settings, "0.0.1", "secret", false, {
    sleepSeconds: 30,
    wardMemory: " ",
  });
  expect(reloaded.wardMemoryReader.read()).toBeNull();
  expect(reloaded.tessMemoryReader.read()).toBe("Prefer USDC.");
});

test("rejects Tess memory without a valid wallet and rolls back other settings if memory storage fails", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);

  expect(() =>
    app.save(settings, "", "", false, {
      sleepSeconds: 30,
      tessMemory: "Should fail without wallet.",
    }),
  ).toThrow(/account ID/i);
  expect(storage.values.size).toBe(0);

  const failingMemoryStorage = failingStorage("swarmex.council-memory.v1:");
  const rollbackApp = new AppSettings(failingMemoryStorage);
  expect(() =>
    rollbackApp.save(settings, "0.0.42", "secret", false, {
      sleepSeconds: 15,
      tessMemory: "Prefer USDC.",
    }),
  ).toThrow(/Could not save settings/);
  expect(failingMemoryStorage.values.size).toBe(0);
  expect(rollbackApp.council.current()).toEqual({ sleepSeconds: 30 });
  expect(rollbackApp.completion.current()).toEqual(defaultCompletionSettings);
});

test("scopes auto-spend per wallet, defaults to off, ignores credentials, and rolls back storage failures", () => {
  const storage = memoryStorage();
  const app = new AppSettings(storage);

  expect(app.isAutoSpendEnabled("")).toBe(false);
  expect(app.isAutoSpendEnabled("0.0.1")).toBe(false);

  app.signing.update("0.0.1", "secret-key");
  expect(app.isAutoSpendEnabled("0.0.1")).toBe(false);

  app.save(settings, "0.0.1", "secret-key", false, {
    sleepSeconds: 30,
    autoSpend: true,
  });
  expect(app.isAutoSpendEnabled("0.0.1")).toBe(true);
  expect(app.isAutoSpendEnabled("0.0.99")).toBe(false);

  const reloaded = new AppSettings(storage);
  expect(reloaded.isAutoSpendEnabled("0.0.1")).toBe(true);
  expect(reloaded.isAutoSpendEnabled("0.0.99")).toBe(false);

  let notifications = 0;
  const stop = reloaded.subscribe(() => {
    notifications++;
  });
  reloaded.save(settings, "0.0.1", "secret-key", false, {
    sleepSeconds: 30,
    autoSpend: false,
  });
  expect(reloaded.isAutoSpendEnabled("0.0.1")).toBe(false);
  expect(notifications).toBe(1);
  reloaded.writeCouncilMemory("ward", "0.0.1", "Flag > 2 HBAR.");
  expect(notifications).toBe(2);
  stop();

  expect(() =>
    reloaded.save(settings, "", "", false, {
      sleepSeconds: 30,
      autoSpend: true,
    }),
  ).toThrow(/account ID/i);

  const failingAutoSpend = failingStorage("swarmex.council-auto-spend.v1:");
  const rollbackApp = new AppSettings(failingAutoSpend);
  expect(() =>
    rollbackApp.save(settings, "0.0.42", "secret", false, {
      sleepSeconds: 15,
      autoSpend: true,
    }),
  ).toThrow(/Could not save settings/);
  expect(failingAutoSpend.values.size).toBe(0);
  expect(rollbackApp.isAutoSpendEnabled("0.0.42")).toBe(false);
  expect(rollbackApp.council.current()).toEqual({ sleepSeconds: 30 });
});
