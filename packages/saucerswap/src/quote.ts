import { formatUnits, Interface, parseUnits, solidityPacked } from "ethers";
import { evmAddress, readContract, requestMirrorNode } from "./mirror-node.js";
import type { testnet } from "./testnet.js";

type Deployment = typeof testnet;
type Asset = Deployment["assets"][number];
type TokenReference = Asset["symbol"] | `0.0.${number}`;

export type SwapRequest = Readonly<{
  from: TokenReference;
  to: TokenReference;
  amount: string;
  mode?: "exact-in" | "exact-out";
  slippageBps?: number;
  deadlineSeconds?: number;
}>;

export type SwapQuote = Readonly<{
  from: Asset["symbol"];
  to: Asset["symbol"];
  amountIn: string;
  amountOut: string;
  route: readonly Asset["symbol"][];
  expiresAt: string;
}> &
  (
    | Readonly<{ mode: "exact-in"; minAmountOut: string }>
    | Readonly<{ mode: "exact-out"; maxAmountIn: string }>
  );

const factory = new Interface([
  "function getPool(address tokenA,address tokenB,uint24 fee) view returns (address pool)",
]);

const quoter = new Interface([
  "function quoteExactInput(bytes path,uint256 amountIn) returns (uint256 amountOut,uint160[] sqrtPriceX96AfterList,uint32[] initializedTicksCrossedList,uint256 gasEstimate)",
  "function quoteExactOutput(bytes path,uint256 amountOut) returns (uint256 amountIn,uint160[] sqrtPriceX96AfterList,uint32[] initializedTicksCrossedList,uint256 gasEstimate)",
]);

function findAsset(deployment: Deployment, reference: TokenReference) {
  const asset = deployment.assets.find(
    ({ symbol, id, native }) =>
      symbol === reference || (!native && id === reference),
  );
  if (!asset) throw new Error("Choose a supported testnet asset.");
  return asset;
}

function positiveAmount(value: bigint) {
  if (value <= 0n || value > (1n << 63n) - 1n) {
    throw new Error(
      "Amount must be positive and within the Hedera token limit.",
    );
  }
  return value;
}

function parseAmount(amount: string, decimals: number) {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(amount)) {
    throw new Error("Enter a positive decimal amount.");
  }
  if ((amount.split(".")[1]?.length ?? 0) > decimals) {
    throw new Error(`Enter at most ${decimals} decimal places.`);
  }
  return positiveAmount(parseUnits(amount, decimals));
}

async function verifyAndPackPath(
  deployment: Deployment,
  [first, ...hops]: [Asset, ...Asset[]],
) {
  const types = ["address"];
  const values: (string | number)[] = [evmAddress(first.id)];
  let from = first;
  for (const to of hops) {
    const token = from.id === deployment.wrappedHbar.id ? to.id : from.id;
    const pool = deployment.pools.find((pool) => pool.token === token);
    if (!pool) throw new Error("No supported testnet route for this pair.");

    const factoryResult = await readContract(
      deployment.mirror,
      deployment.factory,
      factory.encodeFunctionData("getPool", [
        evmAddress(from.id),
        evmAddress(to.id),
        pool.fee,
      ]),
    );
    const [poolAddress] = factory.decodeFunctionResult(
      "getPool",
      factoryResult,
    );
    // CREATE2 pools have EVM aliases distinct from their long-zero contract IDs.
    const identity = await requestMirrorNode<{
      contract_id: string;
      evm_address: string;
      deleted: boolean;
    }>(`${deployment.mirror}/contracts/${pool.id}`);
    if (
      identity.deleted ||
      identity.contract_id !== pool.id ||
      poolAddress.toLowerCase() !== identity.evm_address?.toLowerCase()
    ) {
      throw new Error("Could not verify the testnet pool for this route.");
    }
    types.push("uint24", "address");
    values.push(pool.fee, evmAddress(to.id));
    from = to;
  }
  return solidityPacked(types, values);
}

export type QuotedRoute = Readonly<{
  quote: SwapQuote;
  from: Asset;
  to: Asset;
  path: string;
  spendCap: bigint;
  receiveFloor: bigint;
  deadline: number;
}>;

export async function quoteRoute(
  deployment: Deployment,
  {
    from: source,
    to: target,
    amount,
    mode = "exact-in",
    slippageBps = 50,
    deadlineSeconds = 180,
  }: SwapRequest,
): Promise<QuotedRoute> {
  const from = findAsset(deployment, source);
  const to = findAsset(deployment, target);
  if (from.id === to.id)
    throw new Error("No supported testnet route for this pair.");
  if (mode !== "exact-in" && mode !== "exact-out")
    throw new Error("Choose exact input or exact output.");
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 1000) {
    throw new Error("Slippage must be 0–1000 basis points.");
  }
  if (
    !Number.isInteger(deadlineSeconds) ||
    deadlineSeconds < 30 ||
    deadlineSeconds > 1200
  ) {
    throw new Error("Deadline must be 30–1200 seconds.");
  }
  const exactOut = mode === "exact-out";
  const requestedAmount = parseAmount(amount, (exactOut ? to : from).decimals);
  const whbar = deployment.wrappedHbar;
  const via = from.id === whbar.id || to.id === whbar.id ? [] : [whbar];
  // For exact output the V2 callback traverses the route backwards.
  const path = await verifyAndPackPath(
    deployment,
    exactOut ? [to, ...via, from] : [from, ...via, to],
  );
  const method = exactOut ? "quoteExactOutput" : "quoteExactInput";
  const quoterResult = await readContract(
    deployment.mirror,
    deployment.quoter,
    quoter.encodeFunctionData(method, [path, requestedAmount]),
  );
  const estimatedAmount = positiveAmount(
    BigInt(quoter.decodeFunctionResult(method, quoterResult)[0]),
  );
  const input = exactOut ? estimatedAmount : requestedAmount;
  const output = exactOut ? requestedAmount : estimatedAmount;
  // Round up the allowed spend, and down the guaranteed receive.
  const spendCap = exactOut
    ? positiveAmount((input * BigInt(10_000 + slippageBps) + 9_999n) / 10_000n)
    : input;
  const receiveFloor = exactOut
    ? output
    : positiveAmount((output * BigInt(10_000 - slippageBps)) / 10_000n);
  const deadline = Math.floor(Date.now() / 1000) + deadlineSeconds;
  return {
    quote: Object.freeze({
      from: from.symbol,
      to: to.symbol,
      amountIn: formatUnits(input, from.decimals),
      amountOut: formatUnits(output, to.decimals),
      ...(exactOut
        ? { mode, maxAmountIn: formatUnits(spendCap, from.decimals) }
        : { mode, minAmountOut: formatUnits(receiveFloor, to.decimals) }),
      route: Object.freeze([from, ...via, to].map(({ symbol }) => symbol)),
      expiresAt: new Date(deadline * 1000).toISOString(),
    }),
    from,
    to,
    path,
    spendCap,
    receiveFloor,
    deadline,
  };
}
