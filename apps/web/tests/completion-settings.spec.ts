import { expect, test } from "@playwright/test";
import {
  type CompletionSettings,
  CompletionSettingsStore,
  completionProviderUrl,
  completionSettingsStorageKey,
  defaultCompletionSettings,
  isRemoteHttp,
  loadCompletionSettings,
  saveCompletionSettings,
} from "../src/completion-settings/settings";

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

test("persists non-secret settings and never writes the API key", () => {
  const storage = memoryStorage();
  saveCompletionSettings(settings, storage);

  expect(
    JSON.parse(storage.getItem(completionSettingsStorageKey) ?? "null"),
  ).toEqual({ baseUrl: settings.baseUrl, model: settings.model });

  expect(loadCompletionSettings(storage)).toEqual({
    ...settings,
    apiKey: "",
  });
});

test("the in-memory store keeps the key but only saves the rest", () => {
  const storage = memoryStorage();
  const store = new CompletionSettingsStore(settings, storage);

  expect(store.current().apiKey).toBe("super-secret-key");
  store.update({ ...settings, apiKey: "next-secret" });

  expect(store.current().apiKey).toBe("next-secret");
  expect([...storage.values.values()].join("\n")).not.toContain("next-secret");
});

test("loads defaults from missing or malformed storage", () => {
  expect(loadCompletionSettings(memoryStorage())).toEqual(
    defaultCompletionSettings,
  );
  expect(
    loadCompletionSettings(
      memoryStorage({ [completionSettingsStorageKey]: "{" }),
    ),
  ).toEqual(defaultCompletionSettings);
});

test("requires re-entering the base URL when only split fields were saved", () => {
  const storage = memoryStorage({
    [completionSettingsStorageKey]: JSON.stringify({
      protocol: "http",
      host: "localhost",
      port: "11434",
      basePath: "/v1",
      model: "local-model",
    }),
  });
  expect(loadCompletionSettings(storage)).toEqual({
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
  const store = new CompletionSettingsStore(settings, storage);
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
    expect(() => store.update({ ...settings, baseUrl })).toThrow();
  }
  expect(store.current()).toEqual(settings);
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
  const store = new CompletionSettingsStore(
    defaultCompletionSettings,
    undefined,
  );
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
