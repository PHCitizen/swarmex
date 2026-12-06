import {
  type ConversationId,
  defineExtension,
} from "@earendil-works/pi-durable";
import {
  type CoinGeckoReviewToolHandler,
  createCoinGeckoReviewTool,
} from "./coingecko-review";
import { createReviewMemoryTool } from "./review-memory";
import {
  createSubmitCoinGeckoReviewTool,
  type SubmitCoinGeckoReviewToolHandler,
} from "./submit-coingecko-review";
import { createSwapTool, type SwapToolHandler } from "./swap";
import { createWardSwapTool, type WardSwapToolHandler } from "./ward-swap";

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
export {
  createWardSwapTool,
  type WardSwapToolArgs,
  type WardSwapToolHandler,
  wardSwapToolParameters,
} from "./ward-swap";

export type AgentToolHandlers = Readonly<{
  swap?: SwapToolHandler;
  coingeckoReview?: CoinGeckoReviewToolHandler;
}>;

export function createAgentTools({ swap, coingeckoReview }: AgentToolHandlers) {
  const tools = [
    ...(swap ? [createSwapTool(swap)] : []),
    ...(coingeckoReview ? [createCoinGeckoReviewTool(coingeckoReview)] : []),
  ];
  return tools.length
    ? defineExtension({ name: "council-tools", tools })
    : undefined;
}

/** Each child has its own already-bound handlers. */
export function createCoinGeckoReviewerTools(
  runId: ConversationId,
  handlers: {
    submit: SubmitCoinGeckoReviewToolHandler;
    memory: Parameters<typeof createReviewMemoryTool>;
  },
) {
  return defineExtension({
    name: `coingecko-reviewer:${runId}`,
    tools: [
      createSubmitCoinGeckoReviewTool(handlers.submit),
      createReviewMemoryTool(...handlers.memory),
    ],
  });
}

/** Exposes the quote-only `swap` tool solely to an active Ward review. */
export function createWardTools(runId: string, handler: WardSwapToolHandler) {
  return defineExtension({
    name: `ward-review:${runId}`,
    tools: [createWardSwapTool(handler)],
  });
}
