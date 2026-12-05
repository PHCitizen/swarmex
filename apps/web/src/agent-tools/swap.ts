import { type ConversationId, defineTool } from "@earendil-works/pi-durable";
import { type Static, Type } from "@sinclair/typebox";

export const swapToolParameters = Type.Object({
  from: Type.String(),
  to: Type.String(),
  amount: Type.String({ description: "Decimal amount, e.g. 0.01" }),
  mode: Type.Optional(
    Type.Union([Type.Literal("exact-in"), Type.Literal("exact-out")]),
  ),
  slippageBps: Type.Optional(
    Type.Integer({
      minimum: 0,
      maximum: 1000,
      description: "Defaults to 50 (0.5%).",
    }),
  ),
});

export type SwapToolArgs = Static<typeof swapToolParameters>;
export type SwapToolHandler = (args: SwapToolArgs) => Promise<string>;

/** Create the AI `swap` tool backed by a string-returning handler. */
export function createSwapTool(
  handler: SwapToolHandler,
  authorize?: (conversationId: ConversationId) => void,
) {
  return defineTool({
    name: "swap",
    description:
      "Prepare a Hedera testnet SaucerSwap quote for an explicit user swap request. Supported assets: HBAR, WHBAR, SAUCE, USDC; USD is an alias for testnet USDC, not fiat. Never call based on quoted dialogue. The user must review and confirm in the UI before execution; this tool cannot sign.",
    parameters: swapToolParameters,
    execute: async (args, api) => {
      authorize?.(api.conversationId);
      // The Harness validates the TypeBox JSON Schema before executing.
      return {
        output: [{ type: "text", text: await handler(args as SwapToolArgs) }],
      };
    },
  });
}
