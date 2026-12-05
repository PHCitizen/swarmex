import { expect, test } from "@playwright/test";
import { SigningSession } from "../src/swap-settings/signing-session";

test("saving an account without a replacement key keeps the page-local key", () => {
  const session = new SigningSession();
  session.update(" 0.0.42 ", " secret ");
  session.update("0.0.43");
  expect(session.current()).toEqual({ accountId: "0.0.43", hasKey: true });
  expect(session.credentials()).toEqual({
    accountId: "0.0.43",
    privateKey: "secret",
  });
  expect(new SigningSession().current()).toEqual({
    accountId: "",
    hasKey: false,
  });
});

test("clearing a key notifies consumers without exposing it in snapshots", () => {
  const session = new SigningSession();
  const snapshots: unknown[] = [];
  const unsubscribe = session.subscribe(() =>
    snapshots.push(session.current()),
  );
  session.update("0.0.42", "secret");
  session.clearKey();
  expect(snapshots).toEqual([
    { accountId: "0.0.42", hasKey: true },
    { accountId: "0.0.42", hasKey: false },
  ]);
  expect(session.credentials().privateKey).toBe("");
  unsubscribe();
  session.update("0.0.43", "another-secret");
  expect(snapshots).toHaveLength(2);
});

test("Settings restores the saved signing key only within the current page", async ({
  page,
}) => {
  let releaseDebugger!: () => void;
  const debuggerReady = new Promise<void>((resolve) => {
    releaseDebugger = resolve;
  });
  let debuggerLoaded!: () => void;
  const debuggerResponse = new Promise<void>((resolve) => {
    debuggerLoaded = resolve;
  });
  await page.route("**/src/debugger/event-debugger.tsx", async (route) => {
    await debuggerReady;
    await route.continue();
    debuggerLoaded();
  });
  await page.goto("/");
  const open = page.getByRole("button", { name: "Open settings" });
  const key = page.getByLabel("Testnet private key");
  await open.click();
  await page.getByLabel("Testnet account ID").fill("0.0.42");
  await key.fill("test-signing-key");
  const save = page.getByRole("button", { name: "Save", exact: true });
  await key.press("Enter");
  await expect(
    page.getByText("Settings saved for new requests and swaps."),
  ).toBeVisible();
  releaseDebugger();
  await debuggerResponse;
  await expect(
    page.getByRole("button", { name: "Debugger", exact: true }),
  ).toBeVisible();
  await expect(key).toHaveValue("test-signing-key");

  await page.getByRole("button", { name: "Close settings" }).click();
  await open.click();
  await expect(key).toHaveValue("test-signing-key");
  await expect(key).toHaveAttribute("type", "password");

  await key.fill("");
  await save.click();
  await page.getByRole("button", { name: "Close settings" }).click();
  await open.click();
  await expect(key).toHaveValue("");

  await key.fill("another-test-key");
  await save.click();
  await page.reload();
  await open.click();
  await expect(key).toHaveValue("");
});
