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

export type AgentToolHandlers = Readonly<
  | { swap?: SwapToolHandler; coingeckoReview?: never }
  | { swap?: never; coingeckoReview: CoinGeckoReviewToolHandler }
>;

/** A Council action turn gets at most one tool. */
export function createAgentTools(handlers: AgentToolHandlers) {
  if (handlers.swap) {
    return defineExtension({
      name: "council-swap",
      tools: [createSwapTool(handlers.swap)],
    });
  }
  if (handlers.coingeckoReview) {
    return defineExtension({
      name: "council-coingecko",
      tools: [createCoinGeckoReviewTool(handlers.coingeckoReview)],
    });
  }
  return undefined;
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
