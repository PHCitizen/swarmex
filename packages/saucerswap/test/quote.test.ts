import assert from "node:assert/strict";
import { test } from "node:test";
import { createSaucerSwap } from "@swarmex/saucerswap";
import { Interface } from "ethers";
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
  assert.equal(quote.mode, "exact-in");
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

void test("quotes exactly 0.01 HBAR with the maximum SAUCE spend rounded up", async (t) => {
  mockTestnet(t, undefined, {
    quoted: 100_001n,
    checkQuote(data) {
      const quoter = new Interface([
        "function quoteExactOutput(bytes,uint256)",
      ]);
      const [path, amountOut] = quoter.decodeFunctionData(
        "quoteExactOutput",
        data,
      );
      assert.equal(amountOut, 1_000_000n);
      assert.equal(
        path,
        "0x0000000000000000000000000000000000003ad2000bb80000000000000000000000000000000000120f46",
      );
    },
  });
  const client = createSaucerSwap({ network: "testnet" });
  const quote = await client.quoteSwap({
    from: "SAUCE",
    to: "HBAR",
    mode: "exact-out",
    amount: "0.01",
  });
  assert.equal(quote.mode, "exact-out");
  assert.equal(quote.amountIn, "0.100001");
  assert.equal(quote.amountOut, "0.01");
  assert.equal(quote.maxAmountIn, "0.100502");
  assert.deepEqual(quote.route, ["SAUCE", "HBAR"]);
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
    client.quoteSwap({ from: "HBAR", to: "WHBAR", amount: "0.01" }),
    /No supported testnet route/,
  );
});
