import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ContractExecuteTransaction,
  PrivateKey,
  Status,
  TokenAssociateTransaction,
  TransactionReceiptQuery,
} from "@hashgraph/sdk";
import { createSaucerSwap } from "@swarmex/saucerswap";
import { Interface } from "ethers";
import { mockTestnet } from "./testnet-fixture.js";

void test("associates the receiving token and submits only the original HBAR quote", async (t) => {
  const key = PrivateKey.generateED25519();
  mockTestnet(t, { publicKey: key.publicKey.toStringRaw() });
  const steps: string[] = [];
  t.mock.method(
    TokenAssociateTransaction.prototype,
    "execute",
    async function (this: TokenAssociateTransaction) {
      steps.push("associate");
      assert.equal(this.tokenIds?.[0]?.toString(), "0.0.1183558");
    },
  );
  const router = new Interface([
    "function multicall(bytes[] data) payable returns (bytes[])",
    "function exactInput((bytes path,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum) params) payable returns (uint256)",
    "function refundETH() payable",
  ]);
  t.mock.method(
    ContractExecuteTransaction.prototype,
    "execute",
    async function (this: ContractExecuteTransaction) {
      steps.push("swap");
      assert.equal(this.contractId?.toString(), "0.0.1414040");
      assert.equal(this.payableAmount?.toTinybars().toString(), "1000000");
      assert.ok(this.functionParameters);
      const [calls] = router.decodeFunctionData(
        "multicall",
        this.functionParameters,
      );
      const [params] = router.decodeFunctionData("exactInput", calls[0]);
      assert.equal(params.amountIn, 1_000_000n);
      assert.equal(params.amountOutMinimum, 99_500n);
      assert.equal(
        params.deadline,
        BigInt(Math.floor(Date.parse(quote.expiresAt) / 1000)),
      );
      assert.equal(
        params.recipient.toLowerCase(),
        "0x000000000000000000000000000000000000002a",
      );
      assert.equal(
        params.path,
        "0x0000000000000000000000000000000000003ad2000bb80000000000000000000000000000000000120f46",
      );
      assert.equal(calls[1], router.encodeFunctionData("refundETH"));
    },
  );
  t.mock.method(TransactionReceiptQuery.prototype, "execute", async () => {
    steps.push("receipt");
    return { status: Status.Success };
  });
  const client = createSaucerSwap({ network: "testnet" });
  const quote = await client.quoteSwap({
    from: "HBAR",
    to: "SAUCE",
    amount: "0.01",
  });
  const credentials = { accountId: "0.0.42", privateKey: key.toStringRaw() };
  await assert.rejects(
    createSaucerSwap({ network: "testnet" }).executeQuotedSwap(
      quote,
      credentials,
    ),
    /original quote/,
  );
  const pending = client.executeQuotedSwap(quote, credentials);
  await assert.rejects(
    client.executeQuotedSwap(quote, credentials),
    /original quote/,
  );
  const result = await pending;
  assert.equal(result.status, "confirmed");
  assert.deepEqual(steps, ["associate", "receipt", "swap", "receipt"]);
  for (const tx of result.transactions) {
    assert.match(tx.id, /^0\.0\.42@\d+\.\d+$/);
    assert.equal(
      tx.hashscan,
      `https://hashscan.io/testnet/transaction/${tx.id}`,
    );
  }
  assert.deepEqual(
    result.transactions.map(({ step, status }) => [step, status]),
    [
      ["associate-output", "confirmed"],
      ["swap", "confirmed"],
    ],
  );
});

void test("a missing swap receipt preserves the confirmed association and never retries", async (t) => {
  const key = PrivateKey.generateED25519();
  mockTestnet(t, { publicKey: key.publicKey.toStringRaw() });
  t.mock.method(TokenAssociateTransaction.prototype, "execute", async () => {});
  const submission = t.mock.method(
    ContractExecuteTransaction.prototype,
    "execute",
    async () => {},
  );
  let receipts = 0;
  t.mock.method(TransactionReceiptQuery.prototype, "execute", async () => {
    if (++receipts === 1) return { status: Status.Success };
    throw new Error(`transport unavailable ${key.toStringRaw()}`);
  });
  const client = createSaucerSwap({ network: "testnet" });
  const quote = await client.quoteSwap({
    from: "HBAR",
    to: "SAUCE",
    amount: "0.01",
  });
  const updates: string[] = [];
  const result = await client.executeQuotedSwap(
    quote,
    { accountId: "0.0.42", privateKey: key.toStringRaw() },
    {
      onTransaction: (tx) => updates.push(`${tx.step}:${tx.status}:${tx.id}`),
    },
  );
  assert.equal(result.status, "unknown");
  const [association, swap] = result.transactions;
  assert.equal(association?.status, "confirmed");
  assert.equal(swap?.status, "unknown");
  assert.ok(swap);
  assert.equal(
    swap.hashscan,
    `https://hashscan.io/testnet/transaction/${swap.id}`,
  );
  assert.equal(submission.mock.callCount(), 1);
  assert.deepEqual(updates, [
    `associate-output:submitting:${association?.id}`,
    `associate-output:confirmed:${association?.id}`,
    `swap:submitting:${swap.id}`,
    `swap:unknown:${swap.id}`,
  ]);
  assert.ok(!JSON.stringify(result).includes(key.toStringRaw()));
});

void test("verifies a swap by its original transaction ID when the submission response is lost", async (t) => {
  const key = PrivateKey.generateED25519();
  mockTestnet(t, { publicKey: key.publicKey.toStringRaw(), associated: true });
  let submittedId: string | undefined;
  let queriedId: string | undefined;
  const submission = t.mock.method(
    ContractExecuteTransaction.prototype,
    "execute",
    async function (this: ContractExecuteTransaction) {
      submittedId = this.transactionId?.toString();
      throw new Error("No submission response");
    },
  );
  t.mock.method(
    TransactionReceiptQuery.prototype,
    "execute",
    async function (this: TransactionReceiptQuery) {
      queriedId = this.transactionId?.toString();
      return { status: Status.Success };
    },
  );
  const client = createSaucerSwap({ network: "testnet" });
  const quote = await client.quoteSwap({
    from: "HBAR",
    to: "SAUCE",
    amount: "0.01",
  });
  const result = await client.executeQuotedSwap(quote, {
    accountId: "0.0.42",
    privateKey: key.toStringRaw(),
  });
  assert.equal(result.status, "confirmed");
  assert.ok(submittedId);
  assert.equal(queriedId, submittedId);
  assert.equal(result.transactions[0]?.id, submittedId);
  assert.equal(submission.mock.callCount(), 1);
});

void test("a definitive failed receipt is distinct from an unknown outcome", async (t) => {
  const key = PrivateKey.generateED25519();
  mockTestnet(t, { publicKey: key.publicKey.toStringRaw(), associated: true });
  t.mock.method(TokenAssociateTransaction.prototype, "execute", () =>
    assert.fail("Already associated"),
  );
  t.mock.method(
    ContractExecuteTransaction.prototype,
    "execute",
    async () => {},
  );
  t.mock.method(TransactionReceiptQuery.prototype, "execute", async () => ({
    status: Status.ContractRevertExecuted,
  }));
  const client = createSaucerSwap({ network: "testnet" });
  const quote = await client.quoteSwap({
    from: "HBAR",
    to: "SAUCE",
    amount: "0.01",
  });
  const result = await client.executeQuotedSwap(quote, {
    accountId: "0.0.42",
    privateKey: key.toStringRaw(),
  });
  assert.equal(result.status, "failed");
  assert.match(result.message ?? "", /CONTRACT_REVERT_EXECUTED/);
  assert.deepEqual(
    result.transactions.map(({ step, status }) => [step, status]),
    [["swap", "failed"]],
  );
});

for (const stop of ["page exit", "quote expiry"] as const) {
  void test(`does not submit the swap if ${stop} occurs after association`, async (t) => {
    const key = PrivateKey.generateED25519();
    mockTestnet(t, { publicKey: key.publicKey.toStringRaw() });
    t.mock.method(
      TokenAssociateTransaction.prototype,
      "execute",
      async () => {},
    );
    const swap = t.mock.method(
      ContractExecuteTransaction.prototype,
      "execute",
      async () => {},
    );
    t.mock.method(TransactionReceiptQuery.prototype, "execute", async () => ({
      status: Status.Success,
    }));
    const client = createSaucerSwap({ network: "testnet" });
    const quote = await client.quoteSwap({
      from: "HBAR",
      to: "SAUCE",
      amount: "0.01",
    });
    const controller = new AbortController();
    const result = await client.executeQuotedSwap(
      quote,
      { accountId: "0.0.42", privateKey: key.toStringRaw() },
      {
        signal: controller.signal,
        onTransaction: ({ step, status }) => {
          if (step !== "associate-output" || status !== "confirmed") return;
          if (stop === "page exit") controller.abort();
          else t.mock.method(Date, "now", () => Date.parse(quote.expiresAt));
        },
      },
    );
    assert.equal(result.status, "failed");
    assert.equal(swap.mock.callCount(), 0);
    assert.deepEqual(
      result.transactions.map(({ step, status }) => [step, status]),
      [["associate-output", "confirmed"]],
    );
  });
}

void test("an already expired original quote is rejected before accessing credentials", async (t) => {
  mockTestnet(t);
  const client = createSaucerSwap({ network: "testnet" });
  const quote = await client.quoteSwap({
    from: "HBAR",
    to: "SAUCE",
    amount: "0.01",
  });
  t.mock.method(Date, "now", () => Date.parse(quote.expiresAt));
  await assert.rejects(
    client.executeQuotedSwap(quote, {
      accountId: "0.0.42",
      privateKey: "not-used",
    }),
    /quote expired/i,
  );
});
