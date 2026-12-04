import type { ExecutionOptions, SigningCredentials } from "./execution.js";
import {
  exactInputQuote,
  type QuotedRoute,
  type SwapQuote,
  type SwapRequest,
} from "./quote.js";
import { testnet } from "./testnet.js";

export type {
  ExecutionOptions,
  SigningCredentials,
  SwapOutcome,
  SwapTransaction,
} from "./execution.js";
export { isNumericTestnetAccountId } from "./execution.js";
export type { SwapQuote, SwapRequest } from "./quote.js";

/** Create a SaucerSwap V2 client for the named deployment. */
export function createSaucerSwap({ network }: { network: "testnet" }) {
  if (network !== testnet.network)
    throw new Error("Unsupported SaucerSwap network.");

  const available = new WeakMap<SwapQuote, QuotedRoute>();

  return {
    maxTransactionFeeHbar: testnet.maxFeeHbar,
    supportedAssets: Object.freeze(
      testnet.assets.map((asset) => Object.freeze({ ...asset })),
    ),
    async quoteSwap(request: SwapRequest) {
      const route = await exactInputQuote(testnet, request);
      available.set(route.quote, route);
      return route.quote;
    },
    async executeQuotedSwap(
      quote: SwapQuote,
      { accountId, privateKey }: SigningCredentials,
      { signal, onTransaction }: ExecutionOptions = {},
    ) {
      const route = available.get(quote);
      if (!route)
        throw new Error("Use an unused original quote from this client.");
      if (Date.now() >= route.deadline * 1000)
        throw new Error("Quote expired. Get a fresh quote.");
      available.delete(quote);
      const { executeHbarSwap } = await import("./execute-hbar-swap.js");
      return executeHbarSwap(
        testnet,
        route,
        { accountId, privateKey },
        { signal, onTransaction },
      );
    },
  };
}
