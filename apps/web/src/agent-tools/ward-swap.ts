import { defineTool } from "@earendil-works/pi-durable";
import { type Static, Type } from "@sinclair/typebox";
import { Check } from "@sinclair/typebox/value";

const nonBlank = Type.String({ minLength: 1, pattern: "\\S" });

export const wardSwapToolParameters = Type.Object(
  {
    from: nonBlank,
    to: nonBlank,
    amount: Type.String({
      minLength: 1,
      pattern: "\\S",
      description: "Exact decimal input amount from Tess's recommendation",
    }),
  },
  { additionalProperties: false },
);

export type WardSwapToolArgs = Static<typeof wardSwapToolParameters>;
export type WardSwapToolHandler = (args: WardSwapToolArgs) => Promise<string>;

/** Create Ward's quote-only `swap` tool backed by a bound review handler. */
export function createWardSwapTool(handler: WardSwapToolHandler) {
  return defineTool({
    name: "swap",
    description:
      "Request a single fresh read-only Hedera testnet SaucerSwap exact-in quote for Tess's exact pair and input amount. Quote-only; cannot change terms, pick a wallet, create a chat swap entry, or sign.",
    parameters: wardSwapToolParameters,
    execute: async (args) => {
      if (!Check(wardSwapToolParameters, args)) {
        throw new Error("Invalid Ward swap quote request.");
      }
      return {
        output: [{ type: "text", text: await handler(args) }],
      };
    },
  });
}
