import assert from "node:assert/strict";
import { test } from "node:test";
import { readContract, request, verifyNetwork } from "../src/config/network.js";
import { TESTNET } from "../src/config/testnet.js";

test("incorrect RPC chain IDs are rejected", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ result: "0x127" }),
  );
  await assert.rejects(verifyNetwork(), /Refusing non-testnet/);
});

test("HTTP errors and simulation errors fail closed without read retries", async (t) => {
  const stub = t.mock.method(globalThis, "fetch", async () =>
    Response.json({}, { status: 429 }),
  );
  await assert.rejects(request(TESTNET.rpc), /HTTP 429/);
  assert.equal(stub.mock.callCount(), 1);
  stub.mock.mockImplementation(async () =>
    Response.json({ error_message: "contract reverted" }),
  );
  await assert.rejects(readContract("0x00", "0x00"), /simulation failed/);
});

test("HTTP redirects are disabled; never follow a service redirect to mainnet", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      assert.equal(options.redirect, "error");
      return Response.json({ result: "0x128" });
    },
  );
  await verifyNetwork();
});
