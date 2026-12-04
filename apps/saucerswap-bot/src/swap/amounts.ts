import { formatUnits, parseUnits } from "ethers";

export const MAX_HTS = (1n << 63n) - 1n;

export function amount(value: string, decimals: number): bigint {
  if (!/^\d+(\.\d+)?$/.test(value))
    throw new Error("Amount must be a positive decimal string.");
  const result = parseUnits(value, decimals);
  return checkedAmount(result);
}

export function checkedAmount(value: bigint): bigint {
  if (value <= 0n || value > MAX_HTS)
    throw new Error("Amount outside positive HTS int64 range.");
  return value;
}

export function slippageBounds(input: bigint, output: bigint, bps: number) {
  if (!Number.isInteger(bps) || bps < 0 || bps > 1000) {
    throw new Error("Slippage must be 0–1000 basis points (maximum 10%).");
  }
  return {
    minimumOut: checkedAmount((output * BigInt(10_000 - bps)) / 10_000n),
    maximumIn: checkedAmount((input * BigInt(10_000 + bps) + 9999n) / 10_000n),
  };
}

export { formatUnits };
