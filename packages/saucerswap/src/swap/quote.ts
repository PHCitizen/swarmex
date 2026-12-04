import { readContract } from "../config/network.js";
import { type Asset, address, TESTNET } from "../config/testnet.js";
import { checkedAmount, slippageBounds } from "./amounts.js";
import { quoter } from "./contracts.js";
import { packedPath, type Route, routeFor, verifyRoute } from "./routes.js";

export interface Quote {
  from: Asset;
  to: Asset;
  exactOut: boolean;
  route: Route;
  input: bigint;
  output: bigint;
  minimumOut: bigint;
  maximumIn: bigint;
  quotedAt: number;
}

export async function quote(
  from: Asset,
  to: Asset,
  value: bigint,
  exactOut = false,
  slippageBps = 50,
): Promise<Quote> {
  checkedAmount(value);
  const route = routeFor(from, to);
  await verifyRoute(route);
  const name = exactOut ? "quoteExactOutput" : "quoteExactInput";
  const data = quoter.encodeFunctionData(name, [
    packedPath(route, exactOut),
    value,
  ]);
  const result = await readContract(address(TESTNET.quoter), data);
  const [quoted] = quoter.decodeFunctionResult(name, result);
  const input = checkedAmount(exactOut ? BigInt(quoted) : value);
  const output = checkedAmount(exactOut ? value : BigInt(quoted));
  return {
    from,
    to,
    exactOut,
    route,
    input,
    output,
    ...slippageBounds(input, output, slippageBps),
    quotedAt: Math.floor(Date.now() / 1000),
  };
}
