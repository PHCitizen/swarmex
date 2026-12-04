import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { AbiCoder } from "ethers";

export function mockTestnet(
  t: TestContext,
  account?: { publicKey: string; associated?: boolean },
) {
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
      if (account && url.endsWith("/accounts/0.0.42")) {
        assert.equal(init?.body, undefined);
        return Response.json({
          account: "0.0.42",
          key: { _type: "ED25519", key: account.publicKey },
        });
      }
      if (
        account &&
        url.endsWith("/accounts/0.0.42/tokens?token.id=0.0.1183558&limit=1")
      ) {
        assert.equal(init?.body, undefined);
        return Response.json({
          tokens: account.associated ? [{ token_id: "0.0.1183558" }] : [],
        });
      }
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
}
