import { exactInputQuote, type SwapRequest } from "./quote.js";
import { testnet } from "./testnet.js";

export type { SwapQuote, SwapRequest } from "./quote.js";

/** Create a read-only SaucerSwap V2 client for the named deployment. */
export function createSaucerSwap({ network }: { network: "testnet" }) {
  if (network !== testnet.network)
    throw new Error("Unsupported SaucerSwap network.");

  return {
    supportedAssets: Object.freeze(
      testnet.assets.map((asset) => Object.freeze({ ...asset })),
    ),
    quoteSwap: (request: SwapRequest) => exactInputQuote(testnet, request),
  };
}
