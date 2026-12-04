import assert from "node:assert/strict";
import { test } from "node:test";
import { createSaucerSwap } from "@swarmex/saucerswap";
import { AbiCoder } from "ethers";

void test("quotes 0.01 HBAR for 0.1 SAUCE with a 0.0995 SAUCE minimum", async (t) => {
  const pool = "0x37814edc1ae88cf27c0c346648721fb04e7e0ae7";
  const encode = AbiCoder.defaultAbiCoder();
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init?: RequestInit) => {
      assert.equal(
        new URL(url).origin,
        "https://testnet.mirrornode.hedera.com",
      );
      if (url.endsWith("/contracts/0.0.2661057")) {
        return Response.json({
          contract_id: "0.0.2661057",
          evm_address: pool,
          deleted: false,
        });
      }
      assert.ok(url.endsWith("/contracts/call"));
      const { to } = JSON.parse(String(init?.body));
      if (to === "0x00000000000000000000000000000000001243ee") {
        return Response.json({ result: encode.encode(["address"], [pool]) });
      }
      assert.equal(to, "0x00000000000000000000000000000000001535b2");
      return Response.json({
        result: encode.encode(
          ["uint256", "uint160[]", "uint32[]", "uint256"],
          [100_000, [], [], 0],
        ),
      });
    },
  );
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
