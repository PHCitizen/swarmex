import { defineExtension, defineTool } from "@earendil-works/pi-durable";
import { type Static, Type } from "@sinclair/typebox";
import type { SwapRequest } from "@swarmex/saucerswap";
import type { SwapSession } from "../../swap/swap-session";

export type ChatSwapRequest = Omit<SwapRequest, "from" | "to"> & {
  from: string;
  to: string;
};

/** Prepare a quoted swap from chat tool arguments; signing stays human-only. */
export async function prepareChatSwap(
  swap: SwapSession,
  request: ChatSwapRequest,
) {
  const current = swap.current();
  if (current.attempt?.status === "running") {
    throw new Error("A swap is already running. Wait for its outcome.");
  }
  if (current.quoteState.status === "loading") {
    throw new Error("A quote is already loading.");
  }

  const assets = current.supportedAssets;
  const resolveAsset = (value: string) => {
    const symbol = value.trim().toUpperCase();
    const resolved = assets.find(
      (asset) => asset.symbol === (symbol === "USD" ? "USDC" : symbol),
    );
    if (!resolved) throw new Error("Choose a supported testnet asset.");
    return resolved.symbol;
  };

  await swap.quote({
    ...request,
    from: resolveAsset(request.from),
    to: resolveAsset(request.to),
  });

  const state = swap.current().quoteState;
  if (state.status === "error") throw new Error(state.message);
  if (state.status !== "quoted") throw new Error("Quote no longer available.");

  return {
    status: "awaiting-human-confirmation",
    network: "testnet",
    quote: state.quote,
    message:
      "Not executed. Review and confirm in the chat swap panel. Configure Swap Settings if review is disabled. USD means testnet USDC, not fiat dollars.",
  };
}

export function createSwapTools(swap: SwapSession) {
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
                await prepareChatSwap(swap, args as Static<typeof parameters>),
              ),
            },
          ],
        }),
      }),
    ],
  });
}
