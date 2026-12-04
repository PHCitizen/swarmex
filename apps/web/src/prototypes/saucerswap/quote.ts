import type { SwapQuote, SwapRequest } from "@swarmex/saucerswap";

export const TOKENS = {
  HBAR: { decimals: 8 },
  SAUCE: { decimals: 6 },
  USDC: { decimals: 6 },
} as const;
export type Token = keyof typeof TOKENS;
export interface SwapInput {
  from: Token;
  to: Token;
  amount: string;
  exactOut: boolean;
  slippage: string;
  deadline: string;
}
export type Preview = {
  input: string;
  output: string;
  minimum: string;
  maximum: string;
  route: string;
} & ({ source: "illustrative" } | { source: "live testnet"; quote: SwapQuote });
function validate(input: SwapInput) {
  if (input.from === input.to) throw new Error("Choose two different assets.");
  if (!/^\d+(\.\d+)?$/.test(input.amount) || Number(input.amount) <= 0) {
    throw new Error("Enter a positive amount.");
  }
  const bps = Number(input.slippage);
  if (!Number.isInteger(bps) || bps < 0 || bps > 1000) {
    throw new Error("Slippage must be 0–1000 bps.");
  }
  const ttl = Number(input.deadline);
  if (!Number.isInteger(ttl) || ttl < 30 || ttl > 1200) {
    throw new Error("Deadline must be 30–1200 seconds.");
  }
}

export function illustrativeQuote(input: SwapInput): Preview {
  validate(input);
  // Fictional reference rates for judging the UI, never a current market price.
  const reference = { HBAR: 1, SAUCE: 1 / 48, USDC: 1 / 2.3 };
  const rate = reference[input.from] / reference[input.to];
  const amount = Number(input.amount);
  const from = input.exactOut ? amount / rate : amount;
  const to = input.exactOut ? amount : amount * rate;
  const tolerance = Number(input.slippage) / 10000;
  return {
    input: from.toFixed(TOKENS[input.from].decimals),
    output: to.toFixed(TOKENS[input.to].decimals),
    minimum: (input.exactOut ? to : to * (1 - tolerance)).toFixed(
      TOKENS[input.to].decimals,
    ),
    maximum: (input.exactOut ? from * (1 + tolerance) : from).toFixed(
      TOKENS[input.from].decimals,
    ),
    source: "illustrative",
    route:
      input.from !== "HBAR" && input.to !== "HBAR"
        ? `${input.from} → WHBAR → ${input.to}`
        : `${input.from} → ${input.to}`,
  };
}

export function swapTerms(input: SwapInput): Omit<SwapRequest, "mode"> {
  return {
    from: input.from,
    to: input.to,
    amount: input.amount,
    slippageBps: input.slippage.trim() ? Number(input.slippage) : NaN,
    deadlineSeconds: Number(input.deadline),
  };
}

export async function liveQuote(input: SwapInput): Promise<Preview> {
  const { quoteSwap } = await import("@swarmex/saucerswap");
  const quote = await quoteSwap({
    ...swapTerms(input),
    mode: input.exactOut ? "exact-out" : "exact-in",
  });
  return {
    input: quote.amountIn,
    output: quote.amountOut,
    minimum: quote.minAmountOut,
    maximum: quote.maxAmountIn,
    route: quote.route.join(" → "),
    source: "live testnet",
    quote,
  };
}
