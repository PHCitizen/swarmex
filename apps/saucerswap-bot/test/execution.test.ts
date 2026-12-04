import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import {
  AccountAllowanceApproveTransaction,
  type AccountBalance,
  AccountBalanceQuery,
  ContractExecuteTransaction,
  Hbar,
  PrivateKey,
  Status,
  TokenAssociateTransaction,
  Transaction,
  type TransactionResponse,
} from "@hashgraph/sdk";
import { hexlify } from "ethers";
import { asset, TESTNET } from "../src/config/testnet.js";
import { slippageBounds } from "../src/swap/amounts.js";
import { router } from "../src/swap/contracts.js";
import { executeSwap } from "../src/swap/execute.js";
import type { Quote } from "../src/swap/quote.js";
import { routeFor } from "../src/swap/routes.js";

function harness(
  t: TestContext,
  options: {
    associated?: boolean;
    failReceipt?: boolean;
    abortAfterApproval?: boolean;
  } = {},
) {
  // Ephemeral local fixture, never funded or used on a network.
  const key = PrivateKey.generateED25519();
  const credentials = {
    accountId: "0.0.123456",
    privateKey: key.toStringDer(),
  };
  const recipient = "0x1111111111111111111111111111111111111111";
  const submitted: Transaction[] = [];
  const logs: string[] = [];
  const controller = new AbortController();
  t.mock.method(console, "log", (line: string) => logs.push(line));
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url === TESTNET.rpc) return Response.json({ result: "0x128" });
    if (url === `${TESTNET.mirror}/accounts/${credentials.accountId}`) {
      return Response.json({
        evm_address: recipient,
        key: { _type: "ED25519", key: key.publicKey.toStringRaw() },
      });
    }
    if (url.includes("/tokens?")) {
      const id = new URL(url).searchParams.get("token.id");
      // SAUCE is the input in token/token tests; USDC the output.
      return Response.json({
        tokens:
          id === "0.0.1183558" || options.associated
            ? [{ token_id: id, balance: 100_000_000 }]
            : [],
      });
    }
    throw new Error(`Unexpected external request in execution test: ${url}`);
  });
  t.mock.method(
    AccountBalanceQuery.prototype,
    "execute",
    async () => ({ hbars: new Hbar(50) }) as AccountBalance,
  );
  t.mock.method(
    Transaction.prototype,
    "execute",
    async function (this: Transaction) {
      submitted.push(this);
      return {
        getReceipt: async () => {
          if (options.failReceipt)
            throw new Error("uncertain receipt: inspect tx before retry");
          if (
            options.abortAfterApproval &&
            this instanceof AccountAllowanceApproveTransaction
          )
            controller.abort();
          return { status: Status.Success };
        },
      } as unknown as TransactionResponse;
    },
  );
  const from = asset("SAUCE");
  const to = asset("USDC");
  const q: Quote = {
    from,
    to,
    exactOut: true,
    route: routeFor(from, to),
    input: 1_000_000n,
    output: 50_000n,
    ...slippageBounds(1_000_000n, 50_000n, 50),
    quotedAt: Math.floor(Date.now() / 1000),
  };
  return { q, credentials, recipient, submitted, logs, controller };
}

test("execution associates before bounded approval, then submits original exact-output plan", async (t) => {
  const h = harness(t);
  await executeSwap(h.q, h.credentials, 180);
  assert.equal(h.submitted.length, 3);
  assert(h.submitted[0] instanceof TokenAssociateTransaction);
  assert.deepEqual(
    h.submitted[0].tokenIds?.map((id) => id.toString()),
    ["0.0.5449"],
  );
  assert(h.submitted[1] instanceof AccountAllowanceApproveTransaction);
  const [approval] = h.submitted[1].tokenApprovals;
  assert.equal(approval?.spenderAccountId?.toString(), TESTNET.router);
  assert.equal(approval?.amount?.toString(), "1005000");
  assert(h.submitted[2] instanceof ContractExecuteTransaction);
  const swap = h.submitted[2];
  assert.equal(swap.regenerateTransactionId, false);
  assert.equal(swap.contractId?.toString(), TESTNET.router);
  assert.equal(swap.gas?.toNumber(), 2_000_000);
  const [params] = router.decodeFunctionData(
    "exactOutput",
    hexlify(swap.functionParameters as Uint8Array),
  );
  assert.equal(params.recipient.toLowerCase(), h.recipient);
  assert.equal(params.amountInMaximum, 1_005_000n);
  assert.equal(params.deadline, BigInt(h.q.quotedAt + 180));
  const submissionLogs = h.logs
    .map((line) => JSON.parse(line))
    .filter((log) => log.status === "submitting");
  assert.equal(submissionLogs.length, 3);
  for (const log of submissionLogs) {
    assert.equal(
      log.hashscan,
      `https://hashscan.io/testnet/transaction/${log.txId}`,
    );
    assert.match(log.txId, /^0\.0\.123456@/);
  }
  assert(h.logs.every((line) => !line.includes(h.credentials.privateKey)));
});

test("associated output is not associated again", async (t) => {
  const h = harness(t, { associated: true });
  await executeSwap(h.q, h.credentials, 180);
  assert.equal(h.submitted.length, 2);
  assert(h.submitted[0] instanceof AccountAllowanceApproveTransaction);
  assert(h.submitted[1] instanceof ContractExecuteTransaction);
});

test("SDK native payable amount is tinybars, with no HTS input allowance", async (t) => {
  const h = harness(t, { associated: true });
  h.q.from = asset("HBAR");
  h.q.to = asset("SAUCE");
  h.q.route = routeFor(h.q.from, h.q.to);
  h.q.exactOut = false;
  h.q.input = 100_000_000n;
  await executeSwap(h.q, h.credentials, 180);
  assert.equal(h.submitted.length, 1);
  assert(h.submitted[0] instanceof ContractExecuteTransaction);
  assert.equal(
    h.submitted[0].payableAmount?.toTinybars().toString(),
    "100000000",
  );
  const [calls] = router.decodeFunctionData(
    "multicall",
    hexlify(h.submitted[0].functionParameters as Uint8Array),
  );
  assert.equal(calls.length, 2);
  router.decodeFunctionData("refundETH", calls[1]);
});

test("uncertain receipt stops before further transactions; no application retry", async (t) => {
  const h = harness(t, { failReceipt: true });
  await assert.rejects(
    executeSwap(h.q, h.credentials, 180),
    /uncertain receipt/,
  );
  assert.equal(h.submitted.length, 1);
  assert.match(h.logs[0] as string, /hashscan\.io\/testnet\/transaction/);
});

test("abort after approval prevents swap submission", async (t) => {
  const h = harness(t, { associated: true, abortAfterApproval: true });
  await assert.rejects(
    executeSwap(h.q, h.credentials, 180, h.controller.signal),
    /abort/i,
  );
  assert.equal(h.submitted.length, 1);
  assert(h.submitted[0] instanceof AccountAllowanceApproveTransaction);
});

test("missing credentials never performs a network request or transaction", async (t) => {
  const h = harness(t);
  const blocked = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected network");
  });
  await assert.rejects(executeSwap(h.q, {}, 180), /requires ACCOUNT_ID/);
  assert.equal(blocked.mock.callCount(), 0);
  assert.equal(h.submitted.length, 0);
});
