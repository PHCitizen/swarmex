import type { SwapRequest } from "@swarmex/saucerswap";
import type { SwapEntries } from "../../swap/swap-entries";

export type ChatSwapRequest = Omit<SwapRequest, "from" | "to"> & {
  from: string;
  to: string;
};

/** Prepare a quoted swap from chat tool arguments; signing stays human-only. */
export async function prepareChatSwap(
  swap: SwapEntries,
  request: ChatSwapRequest,
) {
  const assets = swap.supportedAssets;
  const resolveAsset = (value: string) => {
    const symbol = value.trim().toUpperCase();
    const resolved = assets.find(
      (asset) => asset.symbol === (symbol === "USD" ? "USDC" : symbol),
    );
    if (!resolved) throw new Error("Choose a supported testnet asset.");
    return resolved.symbol;
  };

  const { id: entryId, quoteState } = await swap.add({
    ...request,
    from: resolveAsset(request.from),
    to: resolveAsset(request.to),
  });

  if (quoteState.status === "error") throw new Error(quoteState.message);
  if (quoteState.status !== "quoted")
    throw new Error("Quote no longer available.");

  return {
    entryId,
    status: "awaiting-human-confirmation",
    network: "testnet",
    quote: quoteState.quote,
    message:
      "Not executed. Review and confirm in the chat swap panel. Configure Swap Settings if review is disabled. USD means testnet USDC, not fiat dollars.",
  };
}

/** Adapt a swap session into a string-returning handler for the `swap` tool. */
export function createChatSwapHandler(swap: SwapEntries) {
  return async (request: ChatSwapRequest): Promise<string> =>
    JSON.stringify(await prepareChatSwap(swap, request));
}
