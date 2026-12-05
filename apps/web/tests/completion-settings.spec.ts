import { expect, test } from "@playwright/test";
import {
  type CompletionSettings,
  CompletionSettingsStore,
  completionProviderUrl,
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
  protocol: "https",
  host: "api.example.com",
  port: "8443",
  basePath: "/v1",
  model: "example-model",
  apiKey: "super-secret-key",
};

test("persists non-secret settings and never writes the API key", () => {
  const storage = memoryStorage();
  saveCompletionSettings(settings, storage);

  const stored = [...storage.values.values()].join("\n");
  expect(stored).toContain("api.example.com");
  expect(stored).toContain("example-model");
  expect(stored).not.toContain("super-secret-key");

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
  expect(loadCompletionSettings(memoryStorage())).toMatchObject({
    protocol: "https",
    host: "",
    basePath: "/v1",
    apiKey: "",
  });
  expect(
    loadCompletionSettings(
      memoryStorage({ "swarmex.completion-settings.v1": "{" }),
    ),
  ).toMatchObject({ host: "", apiKey: "" });
});

test("builds exact provider base URLs and validates their parts", () => {
  expect(completionProviderUrl(settings)).toBe(
    "https://api.example.com:8443/v1",
  );
  expect(
    completionProviderUrl({ ...settings, port: "", basePath: "/openai/v1/" }),
  ).toBe("https://api.example.com/openai/v1");

  for (const invalid of [
    { ...settings, host: "" },
    { ...settings, host: "https://api.example.com" },
    { ...settings, host: "api.example.com/path" },
    { ...settings, port: "0" },
    { ...settings, port: "65536" },
    { ...settings, port: "abc" },
    { ...settings, basePath: "v1" },
    { ...settings, basePath: "/v1?key=1" },
  ]) {
    expect(() => completionProviderUrl(invalid)).toThrow();
  }
});

test("warns only for remote HTTP providers", () => {
  expect(isRemoteHttp({ ...settings, protocol: "http" })).toBe(true);
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    expect(isRemoteHttp({ ...settings, protocol: "http", host })).toBe(false);
  }
  expect(isRemoteHttp({ ...settings, protocol: "https" })).toBe(false);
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
