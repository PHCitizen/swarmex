import { parseUnits } from "ethers";
import type { Quote } from "../swap/quote.js";

export interface TradePolicy {
  count: number;
  intervalSeconds: number;
  budget: bigint;
  minimumRate?: string;
}

function rate(value: string): bigint {
  if (!/^\d+(\.\d+)?$/.test(value))
    throw new Error("Rate must be a positive decimal.");
  const parsed = parseUnits(value, 18);
  if (parsed <= 0n) throw new Error("Rate must be positive.");
  return parsed;
}

export function validatePolicy(policy: TradePolicy, inputPerTrade: bigint) {
  if (
    !Number.isInteger(policy.count) ||
    policy.count < 1 ||
    policy.count > 100
  ) {
    throw new Error("Trade count must be 1–100.");
  }
  if (
    !Number.isInteger(policy.intervalSeconds) ||
    policy.intervalSeconds < 15 ||
    policy.intervalSeconds > 86400
  ) {
    throw new Error("Trade interval must be 15–86400 seconds.");
  }
  if (
    policy.budget <= 0n ||
    inputPerTrade * BigInt(policy.count) > policy.budget
  ) {
    throw new Error(
      "Budget must cover amount × count (input asset, excluding transaction fees).",
    );
  }
  if (policy.minimumRate !== undefined) rate(policy.minimumRate);
}

// A rate is human output units per one human input unit. Compare using integers.
// Use the slippage-protected minimum, not an optimistic spot quote.
export function shouldTrade(q: Quote, minimumRate?: string): boolean {
  if (minimumRate === undefined) return true;
  const target = rate(minimumRate);
  return (
    q.minimumOut * 10n ** BigInt(q.from.decimals) * 10n ** 18n >=
    q.input * 10n ** BigInt(q.to.decimals) * target
  );
}
