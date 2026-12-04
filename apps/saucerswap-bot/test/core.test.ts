import assert from "node:assert/strict";
import { test } from "node:test";
import { PrivateKey } from "@hashgraph/sdk";
import { address, asset, loadConfig, TESTNET } from "../src/config/testnet.js";
import { amount, MAX_HTS, slippageBounds } from "../src/swap/amounts.js";
import { router } from "../src/swap/contracts.js";
import { assertFunds, decodeKey } from "../src/swap/execute.js";
import { plan } from "../src/swap/plan.js";
import type { Quote } from "../src/swap/quote.js";
import { packedPath, routeFor, verifyRoute } from "../src/swap/routes.js";
import { shouldTrade, validatePolicy } from "../src/trade/strategy.js";

const recipient = address("0.0.123456");
function fixture(from = "HBAR", to = "SAUCE", exactOut = false): Quote {
  const input = amount("1", asset(from).decimals);
  const output = amount("50", asset(to).decimals);
  return {
    from: asset(from),
    to: asset(to),
    exactOut,
    route: routeFor(asset(from), asset(to)),
    input,
    output,
    ...slippageBounds(input, output, 50),
    quotedAt: 1000,
  };
}

test("one HBAR is 100 million tinybars; SAUCE uses six decimals", () => {
  assert.equal(amount("1", 8), 100_000_000n);
  assert.equal(amount("123.45", 6), 123_450_000n);
  assert.equal(amount("0.00000001", 8), 1n);
  for (const invalid of ["0", "-1", "1e6", "NaN", "Infinity", "1.000000001"]) {
    assert.throws(() => amount(invalid, 8));
  }
  assert.throws(() => amount((MAX_HTS + 1n).toString(), 0));
});

test("50 bps bounds: minimum rounds down, maximum rounds up", () => {
  assert.deepEqual(slippageBounds(1001n, 2001n, 50), {
    minimumOut: 1990n,
    maximumIn: 1007n,
  });
  assert.deepEqual(slippageBounds(100n, 200n, 0), {
    minimumOut: 200n,
    maximumIn: 100n,
  });
  for (const bps of [-1, 1001, 0.5, Number.NaN]) {
    assert.throws(() => slippageBounds(100n, 200n, bps));
  }
  assert.throws(() => slippageBounds(100n, 1n, 50), /positive HTS/);
});

test("token identity is a testnet allowlist, not arbitrary symbols/addresses", () => {
  assert.equal(asset("USDC").id, "0.0.5449");
  assert.equal(asset("0.0.15058").native, false);
  for (const invalid of ["0.0.429274", "0.0.1460200", "ETH"]) {
    assert.throws(() => asset(invalid));
  }
  assert.throws(() => routeFor(asset("HBAR"), asset("WHBAR")), /Same-token/);
});

test("SAUCE/USDC routes through WHBAR; exact-output reverses tokens AND fees", () => {
  assert.deepEqual(routeFor(asset("SAUCE"), asset("USDC")), {
    tokens: ["0.0.1183558", "0.0.15058", "0.0.5449"],
    fees: [3000, 3000],
    pools: ["0.0.2661057", "0.0.9283328"],
  });
  const route = {
    tokens: ["0.0.1", "0.0.2", "0.0.3"],
    fees: [500, 3000],
    pools: [],
  };
  assert.equal(
    packedPath(route, true),
    `${address("0.0.3")}000bb8${address("0.0.2").slice(2)}0001f4${address("0.0.1").slice(2)}`,
  );
});

test("factory verification resolves the pool CREATE2 EVM alias, not its numeric ID address", async (t) => {
  const evmAlias = "0x37814edc1ae88cf27c0c346648721fb04e7e0ae7";
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/contracts/call")) {
      return Response.json({
        result: `0x${evmAlias.slice(2).padStart(64, "0")}`,
      });
    }
    if (url.endsWith("/contracts/0.0.2661057")) {
      return Response.json({
        contract_id: "0.0.2661057",
        evm_address: evmAlias,
        deleted: false,
      });
    }
    throw new Error(`Unexpected endpoint: ${url}`);
  });
  await verifyRoute(routeFor(asset("HBAR"), asset("SAUCE")));
});

test("HBAR exact-input atomically refunds and passes eight-decimal ABI amounts", () => {
  const p = plan(fixture(), recipient, 180, 1000);
  const [calls] = router.decodeFunctionData("multicall", p.data);
  assert.equal(calls.length, 2);
  const [swap] = router.decodeFunctionData("exactInput", calls[0]);
  assert.equal(swap.amountIn, 100_000_000n);
  assert.equal(swap.amountOutMinimum, 49_750_000n);
  assert.equal(swap.recipient.toLowerCase(), recipient);
  assert.equal(swap.deadline, 1180n);
  router.decodeFunctionData("refundETH", calls[1]);
  assert.equal(p.payableTinybars, 100_000_000n);
  assert.equal(p.allowance, 0n);
});

test("HBAR exact-output sends only bounded maximum and refunds within multicall", () => {
  const q = fixture("HBAR", "SAUCE", true);
  const p = plan(q, recipient, 180, 1000);
  const [calls] = router.decodeFunctionData("multicall", p.data);
  const [swap] = router.decodeFunctionData("exactOutput", calls[0]);
  assert.equal(swap.amountOut, 50_000_000n);
  assert.equal(swap.amountInMaximum, 100_500_000n);
  assert.equal(swap.path, packedPath(q.route, true));
  assert.equal(p.payableTinybars, 100_500_000n);
  router.decodeFunctionData("refundETH", calls[1]);
});

for (const exactOut of [false, true]) {
  test(`token-to-HBAR custodies at router then unwraps atomically (exactOut=${exactOut})`, () => {
    const q = fixture("SAUCE", "HBAR", exactOut);
    const p = plan(q, recipient, 180, 1000);
    const [calls] = router.decodeFunctionData("multicall", p.data);
    const [swap] = router.decodeFunctionData(
      exactOut ? "exactOutput" : "exactInput",
      calls[0],
    );
    assert.equal(swap.recipient.toLowerCase(), address(TESTNET.router));
    const [minimum, user] = router.decodeFunctionData("unwrapWHBAR", calls[1]);
    assert.equal(minimum, exactOut ? 5_000_000_000n : 4_975_000_000n);
    assert.equal(user.toLowerCase(), recipient);
    assert.equal(p.payableTinybars, 0n);
    assert.equal(p.allowance, exactOut ? 1_005_000n : 1_000_000n);
  });
}

test("token-to-token does not accidentally unwrap or send native HBAR", () => {
  const p = plan(fixture("SAUCE", "USDC"), recipient, 180, 1000);
  const [swap] = router.decodeFunctionData("exactInput", p.data);
  assert.equal(swap.recipient.toLowerCase(), recipient);
  assert.equal(p.payableTinybars, 0n);
  assert.equal(p.allowance, 1_000_000n);
});

test("approval delay never extends a deadline; expired quotes are rejected", () => {
  assert.equal(plan(fixture(), recipient, 180, 1100).deadline, 1180);
  assert.throws(() => plan(fixture(), recipient, 180, 1180), /expired/);
  for (const ttl of [0, 29, 1201, Number.NaN]) {
    assert.throws(() => plan(fixture(), recipient, ttl, 1000));
  }
});

test("target rate accounts for decimal differences and worst-case slippage", () => {
  const q = fixture(); // 1 HBAR -> 50 SAUCE, protected minimum = 49.75
  assert.equal(shouldTrade(q), true);
  assert.equal(shouldTrade(q, "49.75"), true);
  assert.equal(shouldTrade(q, "49.750001"), false);
  assert.equal(shouldTrade(fixture("SAUCE", "HBAR"), "49.75"), true);
  assert.throws(() => shouldTrade(q, "0"));
});

test("trade loops require bounded checks, interval, and an input budget", () => {
  const valid = {
    count: 3,
    intervalSeconds: 60,
    budget: 300_000_000n,
    minimumRate: "40",
  };
  validatePolicy(valid, 100_000_000n);
  for (const override of [
    { count: 0 },
    { count: 101 },
    { count: Number.NaN },
    { intervalSeconds: 0 },
    { budget: 299_999_999n },
    { minimumRate: "-1" },
  ]) {
    assert.throws(() =>
      validatePolicy({ ...valid, ...override }, 100_000_000n),
    );
  }
});

test("execution reserves fees separately from token or native input", () => {
  assertFunds(1_600_000_000n, 0n, 100_000_000n, true, 3);
  assert.throws(
    () => assertFunds(1_599_999_999n, 0n, 100_000_000n, true, 3),
    /Insufficient HBAR/,
  );
  assert.throws(
    () => assertFunds(1_500_000_000n, 99n, 100n, false, 3),
    /Insufficient input/,
  );
});

for (const type of ["ED25519", "ECDSA_SECP256K1"]) {
  test(`raw and DER private keys must match the testnet account (${type})`, () => {
    const key =
      type === "ED25519"
        ? PrivateKey.generateED25519()
        : PrivateKey.generateECDSA();
    const account = {
      evm_address: null,
      key: { _type: type, key: key.publicKey.toStringRaw() },
    };
    assert.equal(
      decodeKey(key.toStringRaw(), account).toStringDer(),
      key.toStringDer(),
    );
    assert.equal(
      decodeKey(key.toStringDer(), account).toStringDer(),
      key.toStringDer(),
    );
    assert.throws(
      () => decodeKey("invalid", account),
      /PRIVATE_KEY is invalid/,
    );
    assert.throws(
      () => decodeKey(key.toStringDer(), { ...account, key: null }),
      /single-key/,
    );
    assert.throws(
      () =>
        decodeKey(key.toStringDer(), {
          ...account,
          key: { ...account.key, key: "00" },
        }),
      /does not match/,
    );
  });
}

test("NETWORK=mainnet fails before any network access or signing", () => {
  const original = process.env.NETWORK;
  try {
    process.env.NETWORK = "mainnet";
    assert.throws(loadConfig, /Testnet only/);
  } finally {
    if (original === undefined) delete process.env.NETWORK;
    else process.env.NETWORK = original;
  }
});
