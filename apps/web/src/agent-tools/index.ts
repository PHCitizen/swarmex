import {
  type ConversationId,
  defineExtension,
} from "@earendil-works/pi-durable";
import {
  type CoinGeckoReviewToolHandler,
  createCoinGeckoReviewTool,
} from "./coingecko-review";
import { createSwapTool, type SwapToolHandler } from "./swap";

export {
  type CoinGeckoReviewToolHandler,
  coinGeckoReviewToolParameters,
  createCoinGeckoReviewTool,
} from "./coingecko-review";
export {
  createReviewMemoryTool,
  type ReviewMemoryToolArgs,
  type ReviewMemoryToolHandler,
  reviewMemoryToolParameters,
} from "./review-memory";
export {
  createSubmitCoinGeckoReviewTool,
  type SubmitCoinGeckoReviewToolArgs,
  type SubmitCoinGeckoReviewToolHandler,
  submitCoinGeckoReviewToolParameters,
} from "./submit-coingecko-review";
export {
  createSwapTool,
  type SwapToolArgs,
  type SwapToolHandler,
  swapToolParameters,
} from "./swap";

export type AgentToolHandlers = Readonly<{
  swap?: SwapToolHandler;
  coingeckoReview?: CoinGeckoReviewToolHandler;
}>;

/** Build the pi-durable extension for configured AI chat tools. */
export function createAgentTools(
  handlers: AgentToolHandlers,
  authorize?: (conversationId: ConversationId) => void,
) {
  const tools = [
    ...(handlers.swap ? [createSwapTool(handlers.swap, authorize)] : []),
    ...(handlers.coingeckoReview
      ? [createCoinGeckoReviewTool(handlers.coingeckoReview, authorize)]
      : []),
  ];
  if (tools.length === 0) return undefined;
  return defineExtension({
    name:
      tools.length === 2
        ? "council-actions"
        : handlers.swap
          ? "council-swap"
          : "council-coingecko",
    tools,
  });
}
