import { createSaucerSwap, type SwapRequest } from "@swarmex/saucerswap";
import type { SigningSession } from "../swap-settings/signing-session";
import { ManualSwapSession } from "./manual-swap-session";
import { SwapQuoteSession } from "./swap-quote-session";

export type ChatSwapRequest = Omit<SwapRequest, "from" | "to"> & {
  from: string;
  to: string;
};

/** Chat prepares quotes; only the human confirmation control can sign them. */
export class ChatSwapSession {
  readonly #assets;
  readonly quotes: SwapQuoteSession;
  readonly manual: ManualSwapSession;
  readonly maxFee: number;

  constructor(
    signing: SigningSession,
    client = createSaucerSwap({ network: "testnet" }),
  ) {
    this.#assets = client.supportedAssets;
    this.quotes = new SwapQuoteSession(client.quoteSwap);
    this.maxFee = client.maxTransactionFeeHbar;
    this.manual = new ManualSwapSession(
      () => {
        const state = this.quotes.current();
        return state.status === "quoted" ? state.quote : undefined;
      },
      client.executeQuotedSwap,
      Date.now,
      signing,
    );
  }

  async prepare(request: ChatSwapRequest) {
    if (this.manual.current().attempt?.status === "running")
      throw new Error("A swap is already running. Wait for its outcome.");
    if (this.quotes.current().status === "loading")
      throw new Error("A quote is already loading.");
    const asset = (value: string) => {
      const symbol = value.trim().toUpperCase();
      const resolved = this.#assets.find(
        (asset) => asset.symbol === (symbol === "USD" ? "USDC" : symbol),
      );
      if (!resolved) throw new Error("Choose a supported testnet asset.");
      return resolved.symbol;
    };
    await this.quotes.getQuote({
      ...request,
      from: asset(request.from),
      to: asset(request.to),
    });
    const state = this.quotes.current();
    if (state.status === "error") throw new Error(state.message);
    if (state.status !== "quoted")
      throw new Error("Quote no longer available.");
    return {
      status: "awaiting-human-confirmation",
      network: "testnet",
      quote: state.quote,
      message:
        "Not executed. Review and confirm in the chat swap panel. Configure Swap Settings if review is disabled. USD means testnet USDC, not fiat dollars.",
    };
  }
}
