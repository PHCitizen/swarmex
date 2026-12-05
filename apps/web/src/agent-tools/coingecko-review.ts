import { type ConversationId, defineTool } from "@earendil-works/pi-durable";
import { type Static, Type } from "@sinclair/typebox";

export const coinGeckoReviewToolParameters = Type.Object(
  {},
  { additionalProperties: false },
);
export type CoinGeckoReviewToolArgs = Static<
  typeof coinGeckoReviewToolParameters
>;
export type CoinGeckoReviewToolHandler = (
  args: CoinGeckoReviewToolArgs,
) => Promise<string>;

export function createCoinGeckoReviewTool(
  handler: CoinGeckoReviewToolHandler,
  authorize?: (conversationId: ConversationId) => void,
) {
  return defineTool({
    name: "run_coingecko_review",
    description:
      "Read-only CoinGecko review of the user's selected Hedera testnet wallet. Returns deterministic HBAR evidence; cannot quote, sign, or trade.",
    parameters: coinGeckoReviewToolParameters,
    execute: async (args, api) => {
      authorize?.(api.conversationId);
      return {
        output: [
          {
            type: "text",
            text: await handler(args as CoinGeckoReviewToolArgs),
          },
        ],
      };
    },
  });
}
