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

/** Adapt a swap session into a string-returning handler for the `swap` tool. */
export function createChatSwapHandler(swap: SwapSession) {
  return async (request: ChatSwapRequest): Promise<string> =>
    JSON.stringify(await prepareChatSwap(swap, request));
}
