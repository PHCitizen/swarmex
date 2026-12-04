import { solidityPacked } from "ethers";
import { readContract, request } from "../config/network.js";
import { type Asset, address, TESTNET } from "../config/testnet.js";
import { factory } from "./contracts.js";

export interface Route {
  tokens: string[];
  fees: number[];
  pools: string[];
}

// Official test API snapshot, verified against the factory for every quote.
const POOLS = [
  { id: "0.0.2661057", a: "0.0.15058", b: "0.0.1183558", fee: 3000 },
  { id: "0.0.9283328", a: "0.0.5449", b: "0.0.15058", fee: 3000 },
];

export function routeFor(from: Asset, to: Asset): Route {
  if (from.id === to.id)
    throw new Error("Same-token swaps/wrap-only operations are not supported.");
  const whbar = "0.0.15058";
  const tokens =
    from.id === whbar || to.id === whbar
      ? [from.id, to.id]
      : [from.id, whbar, to.id];
  const pools = tokens.slice(1).map((b, i) => {
    const a = tokens[i];
    const pool = POOLS.find(
      (p) => (p.a === a && p.b === b) || (p.a === b && p.b === a),
    );
    if (!pool) throw new Error("No allowlisted testnet pool for this route.");
    return pool;
  });
  return {
    tokens,
    fees: pools.map((p) => p.fee),
    pools: pools.map((p) => p.id),
  };
}

export function packedPath(route: Route, exactOut: boolean): string {
  if (
    route.tokens.length < 2 ||
    route.fees.length !== route.tokens.length - 1
  ) {
    throw new Error("Invalid route.");
  }
  const tokens = exactOut ? [...route.tokens].reverse() : route.tokens;
  const fees = exactOut ? [...route.fees].reverse() : route.fees;
  const types = ["address"];
  const values: (string | number)[] = [address(tokens[0] as string)];
  for (const [i, fee] of fees.entries()) {
    types.push("uint24", "address");
    values.push(fee, address(tokens[i + 1] as string));
  }
  return solidityPacked(types, values);
}

export async function verifyRoute(route: Route): Promise<void> {
  for (const [i, fee] of route.fees.entries()) {
    const data = factory.encodeFunctionData("getPool", [
      address(route.tokens[i] as string),
      address(route.tokens[i + 1] as string),
      fee,
    ]);
    const result = await readContract(address(TESTNET.factory), data);
    const [pool] = factory.decodeFunctionResult("getPool", result);
    // Pools are CREATE2 contracts: their EVM aliases are NOT their long-zero IDs.
    const identity = await request<{
      contract_id: string;
      evm_address: string;
      deleted: boolean;
    }>(`${TESTNET.mirror}/contracts/${route.pools[i]}`);
    if (
      identity.deleted ||
      identity.contract_id !== route.pools[i] ||
      pool.toLowerCase() !== identity.evm_address.toLowerCase()
    ) {
      throw new Error("Factory pool mismatch: refusing unverified route.");
    }
  }
}
