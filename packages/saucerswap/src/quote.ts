import { formatUnits, Interface, parseUnits, solidityPacked } from "ethers";
import type { testnet } from "./testnet.js";

type Deployment = typeof testnet;
type Asset = Deployment["assets"][number];
type TokenReference = Asset["symbol"] | `0.0.${number}`;

export type SwapRequest = Readonly<{
  from: TokenReference;
  to: TokenReference;
  amount: string;
  slippageBps?: number;
  deadlineSeconds?: number;
}>;

export type SwapQuote = Readonly<{
  from: Asset["symbol"];
  to: Asset["symbol"];
  mode: "exact-in";
  amountIn: string;
  amountOut: string;
  minAmountOut: string;
  route: readonly Asset["symbol"][];
  expiresAt: string;
}>;

const factory = new Interface([
  "function getPool(address tokenA,address tokenB,uint24 fee) view returns (address pool)",
]);

const quoter = new Interface([
  "function quoteExactInput(bytes path,uint256 amountIn) returns (uint256 amountOut,uint160[] sqrtPriceX96AfterList,uint32[] initializedTicksCrossedList,uint256 gasEstimate)",
]);

function address(id: string) {
  return `0x${BigInt(id.slice(4)).toString(16).padStart(40, "0")}`;
}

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
  if (!/^\d+(\.\d+)?$/.test(amount)) {
    throw new Error("Enter a positive decimal amount.");
  }
  if ((amount.split(".")[1]?.length ?? 0) > decimals) {
    throw new Error(`Enter at most ${decimals} decimal places.`);
  }
  return positiveAmount(parseUnits(amount, decimals));
}

async function request<T>(
  url: string,
  body?: { to: string; data: string },
): Promise<T> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify({ block: "latest", ...body }) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok)
    throw new Error(
      `Hedera testnet quote service returned HTTP ${response.status}.`,
    );
  return (await response.json()) as T;
}

async function readContract(deployment: Deployment, id: string, data: string) {
  const response = await request<{ result?: string; error_message?: string }>(
    `${deployment.mirror}/contracts/call`,
    { to: address(id), data },
  );
  if (!response.result || response.error_message) {
    throw new Error("Hedera testnet could not simulate this route.");
  }
  return response.result;
}

export async function exactInputQuote(
  deployment: Deployment,
  {
    from: source,
    to: target,
    amount,
    slippageBps = 50,
    deadlineSeconds = 180,
  }: SwapRequest,
): Promise<SwapQuote> {
  const from = findAsset(deployment, source);
  const to = findAsset(deployment, target);
  const pool = deployment.pools.find(({ token }) => token === to.id);
  if (!from.native || !pool)
    throw new Error("No supported HBAR-to-token route for this pair.");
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
  const input = parseAmount(amount, from.decimals);
  const tokens = [address(from.id), address(to.id)];
  const factoryResult = await readContract(
    deployment,
    deployment.factory,
    factory.encodeFunctionData("getPool", [...tokens, pool.fee]),
  );
  const [poolAddress] = factory.decodeFunctionResult("getPool", factoryResult);
  // CREATE2 pools have EVM aliases distinct from their long-zero contract IDs.
  const identity = await request<{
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
  const path = solidityPacked(
    ["address", "uint24", "address"],
    [tokens[0], pool.fee, tokens[1]],
  );
  const result = await readContract(
    deployment,
    deployment.quoter,
    quoter.encodeFunctionData("quoteExactInput", [path, input]),
  );
  const [output] = quoter.decodeFunctionResult(
    "quoteExactInput",
    result,
  ) as unknown as [bigint];
  const minimum = positiveAmount(
    (positiveAmount(output) * BigInt(10_000 - slippageBps)) / 10_000n,
  );
  return Object.freeze({
    from: from.symbol,
    to: to.symbol,
    mode: "exact-in",
    amountIn: formatUnits(input, from.decimals),
    amountOut: formatUnits(output, to.decimals),
    minAmountOut: formatUnits(minimum, to.decimals),
    route: Object.freeze([from.symbol, to.symbol]),
    expiresAt: new Date(Date.now() + deadlineSeconds * 1000).toISOString(),
  });
}
