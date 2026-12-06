import { expect, test } from "@playwright/test";
import { councilWalletDisclosure } from "../src/settings/app-settings";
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

test("Settings restores remembered credentials after reload and forgets them on opt-out", async ({
  page,
}) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "Open settings" });
  const save = page.getByRole("button", { name: "Save", exact: true });
  const remember = page.getByRole("checkbox", {
    name: "Remember credentials on this browser",
  });
  const apiKey = page.getByLabel("API key", { exact: true });
  const account = page.getByLabel("Testnet account ID");
  const privateKey = page.getByLabel("Testnet private key");

  await open.click();
  await apiKey.fill("test-api-key");
  await account.fill("0.0.42");
  await privateKey.fill("test-signing-key");
  await remember.check();
  await save.click();

  await page.reload();
  await open.click();
  await expect(remember).toBeChecked();
  await expect(apiKey).toHaveValue("test-api-key");
  await expect(account).toHaveValue("0.0.42");
  await expect(privateKey).toHaveValue("test-signing-key");

  await remember.uncheck();
  await save.click();
  await page.reload();
  await open.click();
  await expect(apiKey).toHaveValue("");
  await expect(account).toHaveValue("");
  await expect(privateKey).toHaveValue("");
});

test("Settings edits Tess memory per selected wallet without copying notes when switching wallets", async ({
  page,
}) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "Open settings" });
  const account = page.getByLabel("Testnet account ID");
  const tessMemory = page.getByLabel("Tess memory");
  const remember = page.getByRole("checkbox", {
    name: "Remember credentials on this browser",
  });
  const save = page.getByRole("button", { name: "Save", exact: true });

  await open.click();
  await expect(tessMemory).toBeDisabled();

  await account.fill("0.0.42");
  await expect(tessMemory).toBeEnabled();
  await tessMemory.fill("Prefer USDC over SAUCE.");
  await remember.check();
  await save.click();
  await expect(
    page.getByText("Settings saved for new requests and swaps."),
  ).toBeVisible();

  await account.fill("0.0.99");
  await expect(tessMemory).toHaveValue("");
  await tessMemory.fill("Hold at least 50% HBAR.");
  await save.click();

  await account.fill("0.0.42");
  await expect(tessMemory).toHaveValue("Prefer USDC over SAUCE.");

  await account.fill("0.0.99");
  await expect(tessMemory).toHaveValue("Hold at least 50% HBAR.");
  await save.click();

  await page.reload();
  await open.click();
  await expect(account).toHaveValue("0.0.99");
  await expect(tessMemory).toHaveValue("Hold at least 50% HBAR.");
  await account.fill("0.0.42");
  await expect(tessMemory).toHaveValue("Prefer USDC over SAUCE.");
});

test("Settings scopes auto-spend permission per wallet and explains Ward-only rule interpretation", async ({
  page,
}) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "Open settings" });
  const account = page.getByLabel("Testnet account ID");
  const autoSpend = page.getByRole("checkbox", {
    name: "Allow agent to auto-spend based on rules",
  });
  const remember = page.getByRole("checkbox", {
    name: "Remember credentials on this browser",
  });
  const save = page.getByRole("button", { name: "Save", exact: true });

  await open.click();
  await expect(autoSpend).toBeDisabled();
  await expect(autoSpend).not.toBeChecked();
  await expect(
    page.getByText(/Ward remains the sole interpreter of your rules/),
  ).toBeVisible();

  await account.fill("0.0.42");
  await expect(autoSpend).toBeEnabled();
  await expect(autoSpend).not.toBeChecked();
  await autoSpend.check();
  await remember.check();
  await save.click();

  await account.fill("0.0.99");
  await expect(autoSpend).not.toBeChecked();
  await save.click();

  await page.reload();
  await open.click();
  await expect(account).toHaveValue("0.0.99");
  await expect(autoSpend).not.toBeChecked();
  await account.fill("0.0.42");
  await expect(autoSpend).toBeChecked();
});
