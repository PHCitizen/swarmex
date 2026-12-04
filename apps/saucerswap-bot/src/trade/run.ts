import { setTimeout } from "node:timers/promises";
import type { Asset } from "../config/testnet.js";
import { executeSwap } from "../swap/execute.js";
import { describeQuote, quote } from "../swap/quote.js";
import { shouldTrade, type TradePolicy, validatePolicy } from "./strategy.js";

export interface TradeOptions {
  from: Asset;
  to: Asset;
  input: bigint;
  slippageBps: number;
  deadlineSeconds: number;
  execute: boolean;
  credentials: { accountId?: string; privateKey?: string };
  policy: TradePolicy;
  signal: AbortSignal;
}

export async function runTrade(options: TradeOptions): Promise<void> {
  const { from, to, input, policy, signal } = options;
  validatePolicy(policy, input);
  let committed = 0n;
  for (let i = 0; i < policy.count; i++) {
    signal.throwIfAborted();
    const q = await quote(from, to, input, false, options.slippageBps);
    const eligible = shouldTrade(q, policy.minimumRate);
    console.log(
      JSON.stringify({
        iteration: i + 1,
        execute: options.execute,
        eligible,
        ...describeQuote(q),
      }),
    );
    if (eligible) {
      signal.throwIfAborted();
      if (committed + input > policy.budget)
        throw new Error("Trade budget exhausted.");
      if (options.execute) {
        // Any failure stops the loop. Never auto-retry an ambiguous transaction.
        await executeSwap(
          q,
          options.credentials,
          options.deadlineSeconds,
          signal,
        );
      }
      committed += input;
    }
    if (i + 1 < policy.count)
      await setTimeout(policy.intervalSeconds * 1000, undefined, { signal });
  }
  console.log(
    JSON.stringify({
      status: "complete",
      execute: options.execute,
      inputBudgetUsedRaw: committed.toString(),
    }),
  );
}
