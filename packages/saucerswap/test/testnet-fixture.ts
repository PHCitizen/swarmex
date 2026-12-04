import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { AbiCoder, Interface } from "ethers";

const factory = new Interface([
  "function getPool(address tokenA,address tokenB,uint24 fee) returns (address)",
]);

export function mockTestnet(
  t: TestContext,
  account?: { publicKey: string; associated?: boolean },
  quote?: { quoted: bigint; checkQuote?: (data: string) => void },
) {
  const pools = {
    "0.0.2661057": "0x37814edc1ae88cf27c0c346648721fb04e7e0ae7",
    "0.0.9283328": "0x5555555555555555555555555555555555555555",
  };
  const encode = AbiCoder.defaultAbiCoder();
  return t.mock.method(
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
      const token = url.match(
        /\/accounts\/0\.0\.42\/tokens\?token\.id=(0\.0\.\d+)&limit=1$/,
      )?.[1];
      if (account && token) {
        assert.equal(init?.body, undefined);
        return Response.json({
          tokens: account.associated ? [{ token_id: token }] : [],
        });
      }
      for (const [id, address] of Object.entries(pools)) {
        if (url.endsWith(`/contracts/${id}`)) {
          return Response.json({
            contract_id: id,
            evm_address: address,
            deleted: false,
          });
        }
      }
      assert.ok(url.endsWith("/contracts/call"));
      const { to, data } = JSON.parse(String(init?.body));
      if (to === "0x00000000000000000000000000000000001243ee") {
        const [a, b, fee] = factory.decodeFunctionData("getPool", data);
        assert.equal(fee, 3000n);
        const tokens = [a.toLowerCase(), b.toLowerCase()];
        assert.ok(
          tokens.includes("0x0000000000000000000000000000000000003ad2"),
        );
        const pool = tokens.includes(
          "0x0000000000000000000000000000000000001549",
        )
          ? pools["0.0.9283328"]
          : pools["0.0.2661057"];
        return Response.json({ result: encode.encode(["address"], [pool]) });
      }
      assert.equal(to, "0x00000000000000000000000000000000001535b2");
      quote?.checkQuote?.(data);
      return Response.json({
        result: encode.encode(
          ["uint256", "uint160[]", "uint32[]", "uint256"],
          [quote?.quoted ?? 100_000, [], [], 0],
        ),
      });
    },
  );
}
