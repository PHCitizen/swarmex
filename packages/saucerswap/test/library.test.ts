import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import {
  executeQuotedSwap,
  quoteSwap,
  runTradingPlan,
} from "@swarmex/saucerswap";
import { address, TESTNET } from "../src/config/testnet.js";
import { factory, quoter } from "../src/swap/contracts.js";

const request = { from: "HBAR", to: "SAUCE", amount: "0.01" } as const;
const plan = {
  ...request,
  count: 3,
  intervalSeconds: 15,
  budget: "0.03",
  minimumRate: "50",
};
const signer = { accountId: "0.0.123", privateKey: "not-used" };

function mockQuotes(t: TestContext) {
  const alias = "0x37814edc1ae88cf27c0c346648721fb04e7e0ae7";
  return t.mock.method(
    globalThis,
    "fetch",
    async (url: string, init?: RequestInit) => {
      if (url.endsWith("/contracts/0.0.2661057")) {
        return Response.json({
          contract_id: "0.0.2661057",
          evm_address: alias,
          deleted: false,
        });
      }
      if (url.endsWith("/contracts/call") && typeof init?.body === "string") {
        const { to } = JSON.parse(init.body);
        if (to === address(TESTNET.factory))
          return Response.json({
            result: factory.encodeFunctionResult("getPool", [alias]),
          });
        if (to === address(TESTNET.quoter)) {
          return Response.json({
            result: quoter.encodeFunctionResult("quoteExactInput", [
              100_000,
              [],
              [],
              0,
            ]),
          });
        }
      }
      throw new Error(`Unexpected request: ${url}`);
    },
  );
}

void test("public quotes expose decimal bounds and require the original quote for submission", async (t) => {
  const fetch = mockQuotes(t);
  const quote = await quoteSwap(request);
  assert.deepEqual(quote.route, ["HBAR", "SAUCE"]);
  assert.equal(quote.amountIn, "0.01");
  assert.equal(quote.amountOut, "0.1");
  assert.equal(quote.minAmountOut, "0.0995");
  assert.equal(quote.maxAmountIn, "0.01");
  await assert.rejects(
    executeQuotedSwap({ ...quote }, { signer }),
    /fresh quote/,
  );
  assert.equal(fetch.mock.callCount(), 3);
  // The mock rejects the chain-ID check; retrying still requires a new quote.
  await assert.rejects(
    executeQuotedSwap(quote, { signer }),
    /Unexpected request/,
  );
  await assert.rejects(executeQuotedSwap(quote, { signer }), /fresh quote/);
  assert.equal(fetch.mock.callCount(), 4);
});

void test("trading plans validate maximum exposure before contacting testnet", async (t) => {
  const fetch = mockQuotes(t);
  await assert.rejects(
    runTradingPlan({ ...plan, budget: "0.02999999" }),
    /Budget/,
  );
  await assert.rejects(
    runTradingPlan({ ...plan, intervalSeconds: 14 }),
    /interval/,
  );
  await assert.rejects(runTradingPlan({ ...plan, count: 101 }), /count/);
  assert.equal(fetch.mock.callCount(), 0);
});

void test("a read-only trading plan reports eligible input without signing", async (t) => {
  const fetch = mockQuotes(t);
  const result = await runTradingPlan({ ...plan, count: 1, minimumRate: "9" });
  assert.deepEqual(result, {
    checks: 1,
    eligibleChecks: 1,
    inputBudgetUsed: "0.01",
  });
  assert.equal(fetch.mock.callCount(), 3);
});

void test("aborting a run cancels its next check without signing", async (t) => {
  mockQuotes(t);
  const controller = new AbortController();
  const checks: number[] = [];
  const run = runTradingPlan(plan, {
    signer,
    signal: controller.signal,
    onUpdate(update) {
      assert.ok("iteration" in update);
      // 0.1 SAUCE per 0.01 HBAR does not meet the 50 SAUCE/HBAR target.
      assert.equal(update.eligible, false);
      checks.push(update.iteration);
      setImmediate(() => controller.abort());
    },
  });
  await assert.rejects(run, { name: "AbortError" });
  assert.deepEqual(checks, [1]);
});
