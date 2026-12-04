import { amount, formatUnits } from "../swap/amounts.js";
import {
  fetchQuote,
  prepareSwap,
  presentQuote,
  type SigningAccount,
  type SwapQuote,
  type SwapRequest,
} from "../swap/client.js";
import type { TransactionUpdate } from "../swap/execute.js";
import { shouldTrade, validatePolicy } from "./strategy.js";

export type TradingPlan = Omit<SwapRequest, "mode"> & {
  count: number;
  intervalSeconds: number;
  /** Total input-token units, excluding transaction fees. */
  budget: string;
  /** Minimum protected output units per input unit; omit for scheduled buys. */
  minimumRate?: string;
};

export type TradeUpdate =
  | { iteration: number; eligible: boolean; quote: SwapQuote }
  | TransactionUpdate;

export type TradingResult = {
  checks: number;
  eligibleChecks: number;
  inputBudgetUsed: string;
};

/** Run a bounded exact-input plan. Omitting the signer makes it read-only. */
export async function runTradingPlan(
  plan: TradingPlan,
  options: {
    signer?: SigningAccount;
    signal?: AbortSignal;
    onUpdate?: (update: TradeUpdate) => void;
  } = {},
): Promise<TradingResult> {
  const { swap, policy } = preparePlan(plan);
  const { signer, signal, onUpdate } = options;
  let eligibleChecks = 0;
  for (let i = 0; i < policy.count; i++) {
    const q = await fetchQuote(swap, signal);
    const eligible = shouldTrade(q, policy.minimumRate);
    onUpdate?.({
      iteration: i + 1,
      eligible,
      quote: presentQuote(q, swap.deadlineSeconds),
    });
    if (eligible) {
      signal?.throwIfAborted();
      if (signer) {
        const { executeSwap } = await import("../swap/execute.js");
        signal?.throwIfAborted();
        // Any failure stops the loop. Never auto-retry an ambiguous submission.
        await executeSwap(q, signer, swap.deadlineSeconds, signal, onUpdate);
      }
      eligibleChecks++;
    }
    if (i + 1 < policy.count) await wait(policy.intervalSeconds * 1000, signal);
  }
  return {
    checks: policy.count,
    eligibleChecks,
    inputBudgetUsed: formatUnits(
      BigInt(eligibleChecks) * swap.value,
      swap.from.decimals,
    ),
  };
}

function preparePlan(plan: TradingPlan) {
  try {
    const swap = prepareSwap({ ...plan, mode: "exact-in" });
    const policy = {
      count: plan.count,
      intervalSeconds: plan.intervalSeconds,
      budget: amount(plan.budget, swap.from.decimals),
      minimumRate: plan.minimumRate,
    };
    validatePolicy(policy, swap.value);
    return { swap, policy };
  } catch (error) {
    throw new RangeError(
      error instanceof Error ? error.message : "Invalid trading plan.",
      { cause: error },
    );
  }
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}
