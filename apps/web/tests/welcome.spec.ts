import { expect, type Page, test } from "@playwright/test";
import {
  enteredKey,
  rememberEntry,
  shouldShowWelcome,
} from "../src/welcome/welcome-gate";

// A first visit has to see the front door, so this file opts out of the
// returning-visitor state the other specs share.
test.use({ storageState: { cookies: [], origins: [] } });

function fakeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

function refusingStorage() {
  return {
    getItem: () => {
      throw new Error("storage disabled");
    },
    setItem: () => {
      throw new Error("storage disabled");
    },
  };
}

test("a first visit shows the front door and a returning visit does not", () => {
  const first = fakeStorage();
  expect(shouldShowWelcome(first, "")).toBe(true);

  rememberEntry(first, "");
  expect(first.values.get(enteredKey)).toBe("1");
  expect(shouldShowWelcome(first, "")).toBe(false);
});

test("?welcome replays the front door without clearing the visit", () => {
  const storage = fakeStorage({ [enteredKey]: "1" });
  expect(shouldShowWelcome(storage, "?welcome")).toBe(true);

  rememberEntry(storage, "?welcome");
  expect(storage.values.get(enteredKey)).toBe("1");
  // The stored visit still counts once the replay parameter is gone.
  expect(shouldShowWelcome(storage, "")).toBe(false);
});

test("a browser that refuses storage still gets its front door", () => {
  const storage = refusingStorage();
  expect(shouldShowWelcome(storage, "")).toBe(true);
  expect(() => rememberEntry(storage, "")).not.toThrow();
});

const wordmark = (page: Page) => page.getByRole("heading", { name: "SWARMEX" });
const explore = (page: Page) =>
  page.getByRole("button", { name: /explore the city/i });

test("the welcome screen covers the city until the visitor explores", async ({
  page,
}) => {
  await page.goto("/");
  await expect(wordmark(page)).toBeVisible({ timeout: 20_000 });
  await expect(explore(page)).toBeVisible();
  await expect(page.locator(".welcome")).toHaveCount(1);

  // The city is already mounted and running behind the overlay.
  await expect(page.locator("canvas")).toHaveCount(1);

  await explore(page).click();
  await expect(page.locator(".welcome")).toHaveCount(0, { timeout: 5000 });
  await expect(page.locator("canvas")).toHaveCount(1);
});

test("exploring reveals the same city instead of rebuilding it", async ({
  page,
}) => {
  await page.goto("/");
  await expect(explore(page)).toBeVisible();
  const mounted = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    (window as unknown as { mountedCanvas: unknown }).mountedCanvas = canvas;
    return canvas !== null;
  });
  expect(mounted).toBe(true);

  await explore(page).click();
  await expect(page.locator(".welcome")).toHaveCount(0, { timeout: 5000 });

  const sameCanvas = await page.evaluate(
    () =>
      document.querySelector("canvas") ===
      (window as unknown as { mountedCanvas: unknown }).mountedCanvas,
  );
  expect(sameCanvas).toBe(true);
});

test("a returning visitor lands straight in the city", async ({ page }) => {
  await page.goto("/");
  await expect(explore(page)).toBeVisible();
  await explore(page).click();
  await expect(page.locator(".welcome")).toHaveCount(0, { timeout: 5000 });

  await page.reload();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator(".welcome")).toHaveCount(0);
  await expect(wordmark(page)).toHaveCount(0);
});

test("the explore button answers the keyboard", async ({ page }) => {
  await page.goto("/");
  await expect(explore(page)).toBeVisible({ timeout: 20_000 });
  await expect(explore(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".welcome")).toHaveCount(0, { timeout: 5000 });
});
