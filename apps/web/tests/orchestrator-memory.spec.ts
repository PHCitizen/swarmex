import { expect, test } from "@playwright/test";
import { createCouncilMemoryHandler } from "../src/chat/council-memory";
import { AppSettings } from "../src/settings/app-settings";

test("approval thresholds update Ward's existing memory, not Tess's notes", async () => {
  const settings = new AppSettings();
  settings.signing.update("0.0.123", undefined);
  settings.writeCouncilMemory("ward", "0.0.123", "Avoid SAUCE.");
  settings.writeCouncilMemory("tess", "0.0.123", "Prefer HBAR.");
  const memory = createCouncilMemoryHandler(settings);
  await expect(
    memory({ agent: "ward", operation: "write", note: "New rule" }),
  ).rejects.toThrow("Read the current memory");
  await memory({ agent: "ward", operation: "read" });
  await memory({
    agent: "ward",
    operation: "write",
    note: "Avoid SAUCE.\nRequire user approval when outgoing HBAR is greater than 1 HBAR.",
  });
  expect(settings.readWardMemory("0.0.123")).toContain("greater than 1 HBAR");
  expect(settings.readWardMemory("0.0.123")).toContain("Avoid SAUCE.");
  expect(settings.readTessMemory("0.0.123")).toBe("Prefer HBAR.");
});

test("memory access is invalidated when the selected wallet changes", async () => {
  const settings = new AppSettings();
  settings.signing.update("0.0.123", undefined);
  const memory = createCouncilMemoryHandler(settings);
  await memory({ agent: "ward", operation: "read" });
  settings.signing.update("0.0.456", undefined);
  await expect(
    memory({ agent: "ward", operation: "write", note: "Require approval." }),
  ).rejects.toThrow("selected wallet changed");
  expect(settings.readWardMemory("0.0.456")).toBeNull();
});
