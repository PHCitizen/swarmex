// Throwaway, browser-only quote adapter. No SDK, secrets, or transaction submission.
// Verified IDs/ABI sources: docs/research/saucerswap-testnet.md.
import { formatUnits, Interface, parseUnits, solidityPacked } from "ethers";

export const TOKENS = {
  HBAR: { id: 15058, decimals: 8 },
  SAUCE: { id: 1183558, decimals: 6 },
  USDC: { id: 5449, decimals: 6 },
} as const;
export type Token = keyof typeof TOKENS;
export interface SwapInput {
  from: Token;
  to: Token;
  amount: string;
  exactOut: boolean;
  slippage: string;
  deadline: string;
}
export interface Preview {
  input: string;
  output: string;
  minimum: string;
  maximum: string;
  source: "illustrative" | "live testnet";
  route: string;
}
const evm = (id: number) => `0x${id.toString(16).padStart(40, "0")}`;
const abi = new Interface([
  "function quoteExactInput(bytes path,uint256 amountIn) returns (uint256,uint160[],uint32[],uint256)",
  "function quoteExactOutput(bytes path,uint256 amountOut) returns (uint256,uint160[],uint32[],uint256)",
]);

export function validate(input: SwapInput) {
  if (input.from === input.to) throw new Error("Choose two different assets.");
  if (!/^\d+(\.\d+)?$/.test(input.amount) || Number(input.amount) <= 0) {
    throw new Error("Enter a positive amount.");
  }
  const bps = Number(input.slippage);
  if (!Number.isInteger(bps) || bps < 0 || bps > 1000) {
    throw new Error("Slippage must be 0–1000 bps.");
  }
  const ttl = Number(input.deadline);
  if (!Number.isInteger(ttl) || ttl < 30 || ttl > 1200) {
    throw new Error("Deadline must be 30–1200 seconds.");
  }
}

export function illustrativeQuote(input: SwapInput): Preview {
  validate(input);
  // Fictional reference rates for judging the UI, never a current market price.
  const reference = { HBAR: 1, SAUCE: 1 / 48, USDC: 1 / 2.3 };
  const rate = reference[input.from] / reference[input.to];
  const amount = Number(input.amount);
  const from = input.exactOut ? amount / rate : amount;
  const to = input.exactOut ? amount : amount * rate;
  const tolerance = Number(input.slippage) / 10000;
  return {
    input: from.toFixed(TOKENS[input.from].decimals),
    output: to.toFixed(TOKENS[input.to].decimals),
    minimum: (input.exactOut ? to : to * (1 - tolerance)).toFixed(
      TOKENS[input.to].decimals,
    ),
    maximum: (input.exactOut ? from * (1 + tolerance) : from).toFixed(
      TOKENS[input.from].decimals,
    ),
    source: "illustrative",
    route:
      input.from !== "HBAR" && input.to !== "HBAR"
        ? `${input.from} → WHBAR → ${input.to}`
        : `${input.from} → ${input.to}`,
  };
}

export async function liveQuote(input: SwapInput): Promise<Preview> {
  validate(input);
  const forward: Token[] =
    input.from !== "HBAR" && input.to !== "HBAR"
      ? [input.from, "HBAR", input.to]
      : [input.from, input.to];
  const tokens = input.exactOut ? [...forward].reverse() : forward;
  const types = ["address"];
  const values: (string | number)[] = [evm(TOKENS[tokens[0]].id)];
  for (const token of tokens.slice(1)) {
    types.push("uint24", "address");
    values.push(3000, evm(TOKENS[token].id));
  }
  const fn = input.exactOut ? "quoteExactOutput" : "quoteExactInput";
  const units = parseUnits(
    input.amount,
    TOKENS[input.exactOut ? input.to : input.from].decimals,
  );
  const response = await fetch(
    "https://testnet.mirrornode.hedera.com/api/v1/contracts/call",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        block: "latest",
        to: evm(1390002),
        data: abi.encodeFunctionData(fn, [
          solidityPacked(types, values),
          units,
        ]),
      }),
    },
  );
  if (!response.ok)
    throw new Error(
      `Testnet quote unavailable (${response.status}). Use the illustrative preview.`,
    );
  const result = await response.json();
  if (!result.result || result.error_message)
    throw new Error("No testnet quote for this amount.");
  const [quoted] = abi.decodeFunctionResult(fn, result.result);
  const from: bigint = input.exactOut ? quoted : units;
  const to: bigint = input.exactOut ? units : quoted;
  if (from <= 0n || to <= 0n)
    throw new Error("Amount is too small for this pool.");
  const bps = BigInt(input.slippage);
  return {
    input: formatUnits(from, TOKENS[input.from].decimals),
    output: formatUnits(to, TOKENS[input.to].decimals),
    minimum: formatUnits(
      input.exactOut ? to : (to * (10000n - bps)) / 10000n,
      TOKENS[input.to].decimals,
    ),
    maximum: formatUnits(
      input.exactOut ? (from * (10000n + bps) + 9999n) / 10000n : from,
      TOKENS[input.from].decimals,
    ),
    source: "live testnet",
    route: forward
      .map((token, i) =>
        token === "HBAR" && i > 0 && i < forward.length - 1 ? "WHBAR" : token,
      )
      .join(" → "),
  };
}
