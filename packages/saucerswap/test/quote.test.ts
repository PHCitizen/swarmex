import assert from "node:assert/strict";
import { test } from "node:test";
import { createSaucerSwap } from "@swarmex/saucerswap";
import { mockTestnet } from "./testnet-fixture.js";

void test("quotes 0.01 HBAR for 0.1 SAUCE with a 0.0995 SAUCE minimum", async (t) => {
  mockTestnet(t);
  const client = createSaucerSwap({ network: "testnet" });
  const quote = await client.quoteSwap({
    from: "HBAR",
    to: "SAUCE",
    amount: "0.01",
  });
  assert.equal(quote.amountIn, "0.01");
  assert.equal(quote.amountOut, "0.1");
  assert.equal(quote.minAmountOut, "0.0995");
  assert.deepEqual(quote.route, ["HBAR", "SAUCE"]);
  assert.ok(Date.parse(quote.expiresAt) > Date.now());

  await assert.rejects(
    client.executeQuotedSwap(
      { ...quote },
      { accountId: "0.0.42", privateKey: "test-key" },
    ),
    /original quote/,
  );

  const shorthand = await client.quoteSwap({
    from: "HBAR",
    to: "SAUCE",
    amount: ".01",
  });
  assert.equal(shorthand.amountIn, "0.01");
});

void test("rejects invalid amounts and unsupported pairs before contacting testnet", async (t) => {
  t.mock.method(globalThis, "fetch", () =>
    assert.fail("Unexpected network request"),
  );
  const client = createSaucerSwap({ network: "testnet" });
  await assert.rejects(
    client.quoteSwap({ from: "HBAR", to: "SAUCE", amount: "0.000000001" }),
    /at most 8 decimal places/,
  );
  await assert.rejects(
    client.quoteSwap({ from: "HBAR", to: "HBAR", amount: "0.01" }),
    /No supported HBAR-to-token route/,
  );
});
