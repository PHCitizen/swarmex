import {
  type ConversationId,
  defineTool,
  type ToolRegistration,
} from "@earendil-works/pi-durable";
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
  api: Parameters<ToolRegistration["execute"]>[1],
  context: Parameters<ToolRegistration["execute"]>[2],
) => Promise<string>;

export function createCoinGeckoReviewTool(
  handler: CoinGeckoReviewToolHandler,
  authorize?: (conversationId: ConversationId) => void,
) {
  return defineTool({
    name: "run_coingecko_review",
    description:
      "Delegate a read-only review of the selected Hedera testnet wallet to the CoinGecko reviewer. Returns validated signals and evidence; cannot quote, sign, or trade.",
    parameters: coinGeckoReviewToolParameters,
    execute: async (args, api, context) => {
      authorize?.(api.conversationId);
      return {
        output: [
          {
            type: "text",
            text: await handler(args as CoinGeckoReviewToolArgs, api, context),
          },
        ],
      };
    },
  });
}
