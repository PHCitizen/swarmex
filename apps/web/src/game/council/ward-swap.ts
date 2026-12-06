import type { SwapQuote, SwapRequest } from "@swarmex/saucerswap";
import {
  isUsableLiveQuote,
  parseTokenUnits,
  raceAbort,
  supportedBySymbol,
} from "./swap-quote";
import type { SupportedSwapAsset } from "./trade-debate";

export type WardSwapRequest = Readonly<{
  from: string;
  to: string;
  amount: string;
  mode?: "exact-in" | "exact-out";
  slippageBps?: number;
}>;

export type WardSwapSessionOptions = Readonly<{
  from: SupportedSwapAsset;
  to: SupportedSwapAsset;
  amount: string;
  quoteSwap: (request: SwapRequest, signal: AbortSignal) => Promise<SwapQuote>;
  now: () => number;
  signal: AbortSignal;
}>;

export type WardSwapSession = Readonly<{
  requestQuote: (args: WardSwapRequest) => Promise<{
    status: "quoted-for-review";
    network: "testnet";
    quote: SwapQuote & { mode: "exact-in" };
  }>;
  liveQuote: () => (SwapQuote & { mode: "exact-in" }) | undefined;
  failureReason: () => string | undefined;
  close: () => void;
}>;

/**
 * Plain-TS domain adapter for Ward's single, bound, quote-only `swap` request.
 * Never touches `SwapEntries` or signing credentials.
 */
export function createWardSwapSession({
  from,
  to,
  amount,
  quoteSwap,
  now,
  signal,
}: WardSwapSessionOptions): WardSwapSession {
  const fromAsset = supportedBySymbol.get(from);
  const toAsset = supportedBySymbol.get(to);
  const expectedUnits = fromAsset
    ? parseTokenUnits(amount, fromAsset.decimals)
    : null;

  let active = true;
  let used = false;
  let quote: (SwapQuote & { mode: "exact-in" }) | undefined;
  let failure: string | undefined;

  const assertActive = () => {
    if (!active || signal.aborted) {
      throw new Error("Ward review is no longer active.");
    }
  };

  return {
    async requestQuote(args: WardSwapRequest) {
      assertActive();
      if (used) {
        throw new Error(
          "Ward already requested a fresh quote for this review.",
        );
      }
      if (!fromAsset || !toAsset || expectedUnits === null) {
        failure = "Tess's recommendation has invalid swap parameters.";
        throw new Error(failure);
      }
      if (
        (args.mode !== undefined && args.mode !== "exact-in") ||
        args.slippageBps !== undefined
      ) {
        throw new Error(
          "Ward's swap quote cannot alter swap mode or slippage.",
        );
      }
      const requestedFrom =
        typeof args.from === "string" ? args.from.trim().toUpperCase() : "";
      const requestedTo =
        typeof args.to === "string" ? args.to.trim().toUpperCase() : "";
      const requestedUnits =
        typeof args.amount === "string"
          ? parseTokenUnits(args.amount.trim(), fromAsset.decimals)
          : null;
      if (
        requestedFrom !== from ||
        requestedTo !== to ||
        requestedUnits !== expectedUnits
      ) {
        throw new Error(
          "Ward's swap quote must match Tess's exact pair and input amount.",
        );
      }

      used = true;
      let raw: SwapQuote;
      try {
        raw = await raceAbort(
          quoteSwap({ from, to, amount, mode: "exact-in" }, signal),
          signal,
        );
      } catch (error) {
        if (!active || signal.aborted) {
          throw new Error("Ward review is no longer active.");
        }
        failure = "Fresh quote request failed.";
        throw error instanceof Error
          ? new Error(failure, { cause: error })
          : new Error(failure);
      }
      assertActive();
      if (!isUsableLiveQuote(raw, fromAsset, toAsset, expectedUnits, now())) {
        failure =
          "Fresh quote was expired or mismatched the requested parameters.";
        throw new Error(failure);
      }
      quote = raw;
      return {
        status: "quoted-for-review" as const,
        network: "testnet" as const,
        quote: raw,
      };
    },
    liveQuote() {
      if (!active || signal.aborted || !quote) return undefined;
      return Date.parse(quote.expiresAt) > now() ? quote : undefined;
    },
    failureReason() {
      if (failure) return failure;
      if (quote && Date.parse(quote.expiresAt) <= now()) {
        return "Ward's fresh quote has expired.";
      }
      return undefined;
    },
    close() {
      active = false;
    },
  };
}

/** Adapt a Ward quote session into a string-returning handler for the `swap` tool. */
export function createWardSwapHandler(session: WardSwapSession) {
  return async (request: WardSwapRequest): Promise<string> =>
    JSON.stringify(await session.requestQuote(request));
}
