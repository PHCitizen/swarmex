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
