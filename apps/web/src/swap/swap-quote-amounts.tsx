import type { SwapQuote } from "@swarmex/saucerswap";

export function SwapQuoteAmounts({ quote }: { quote: SwapQuote }) {
  return quote.mode === "exact-out" ? (
    <>
      <p>
        Exact receive: {quote.amountOut} {quote.to}
      </p>
      <p>
        Quoted spend: {quote.amountIn} {quote.from}
      </p>
      <p>
        Maximum spend: {quote.maxAmountIn} {quote.from}
      </p>
    </>
  ) : (
    <>
      <p>
        Exact spend: {quote.amountIn} {quote.from}
      </p>
      <p>
        Quoted receive: {quote.amountOut} {quote.to}
      </p>
      <p>
        Minimum receive: {quote.minAmountOut} {quote.to}
      </p>
    </>
  );
}
