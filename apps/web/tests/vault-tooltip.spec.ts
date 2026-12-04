import { expect, test } from "@playwright/test";
import { vaultTooltip } from "../src/treasury/vault-tooltip";

test("Vault reports the actual $52.79 estimate and inventory, not a fixed $52", () => {
  expect(
    vaultTooltip({
      accountId: "0.0.11711209",
      status: "ready",
      portfolio: { usd: 52.79, diamonds: 0n, goldBars: 5n, unpriced: [] },
    }),
  ).toBe("Estimated Value: $52.79");
});

test("Vault keeps the estimate short even when holdings are unpriced", () => {
  expect(
    vaultTooltip({
      accountId: "0.0.42",
      status: "ready",
      portfolio: {
        usd: 0,
        diamonds: 0n,
        goldBars: 0n,
        unpriced: ["0.0.99"],
      },
    }),
  ).toBe("Estimated Value: $0");
});

test("Vault omits unnecessary decimal places for whole dollar values", () => {
  expect(
    vaultTooltip({
      accountId: "0.0.42",
      status: "ready",
      portfolio: { usd: 5, diamonds: 0n, goldBars: 0n, unpriced: [] },
    }),
  ).toBe("Estimated Value: $5");
});

test("Vault distinguishes an unset account, loading, and failed balances", () => {
  expect(vaultTooltip({ accountId: "", status: "empty" })).toBe(
    "Vault\nSet your Testnet account ID in Settings.",
  );
  expect(vaultTooltip({ accountId: "0.0.42", status: "loading" })).toBe(
    "Vault\nLoading balance…",
  );
  expect(
    vaultTooltip({
      accountId: "0.0.42",
      status: "error",
      error: "Mirror Node unavailable.",
    }),
  ).toBe("Vault\nMirror Node unavailable.");
});
