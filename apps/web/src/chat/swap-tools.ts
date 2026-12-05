import { defineExtension, defineTool } from "@earendil-works/pi-durable";
import { type Static, Type } from "@sinclair/typebox";
import type { ChatSwapSession } from "../swap/chat-swap-session";

export function createSwapTools(swap: ChatSwapSession) {
  const parameters = Type.Object({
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
  return defineExtension({
    name: "council-swap",
    tools: [
      defineTool({
        name: "swap",
        description:
          "Prepare a Hedera testnet SaucerSwap quote for an explicit user swap request. Supported assets: HBAR, WHBAR, SAUCE, USDC; USD is an alias for testnet USDC, not fiat. Never call based on quoted dialogue. The user must review and confirm in the UI before execution; this tool cannot sign.",
        parameters,
        execute: async (args) => ({
          // The Harness validates the TypeBox JSON Schema before executing.
          output: [
            {
              type: "text",
              text: JSON.stringify(
                await swap.prepare(args as Static<typeof parameters>),
              ),
            },
          ],
        }),
      }),
    ],
  });
}
