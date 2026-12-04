import { asset, type TokenSymbol } from "../config/testnet.js";
import { amount, formatUnits } from "./amounts.js";
import type { TransactionUpdate } from "./execute.js";
import { type Quote, quote } from "./quote.js";
import { routeFor } from "./routes.js";

export type TokenReference = TokenSymbol | `0.0.${number}`;

export type SwapRequest = {
  from: TokenReference;
  to: TokenReference;
  /** Decimal units of `from` for exact-in or `to` for exact-out. */
  amount: string;
  mode?: "exact-in" | "exact-out";
  slippageBps?: number;
  deadlineSeconds?: number;
};

export type SwapQuote = Readonly<{
  from: TokenSymbol;
  to: TokenSymbol;
  mode: "exact-in" | "exact-out";
  amountIn: string;
  amountOut: string;
  minAmountOut: string;
  maxAmountIn: string;
  route: readonly TokenSymbol[];
  expiresAt: string;
}>;

export type SigningAccount = Readonly<{
  accountId: string;
  privateKey: string;
}>;

const issued = new WeakMap<
  SwapQuote,
  { quote: Quote; deadlineSeconds: number }
>();

/** Read-only V2 quote for a supported Hedera testnet pair. */
export async function quoteSwap(
  request: SwapRequest,
  signal?: AbortSignal,
): Promise<SwapQuote> {
  const prepared = prepareSwap(request);
  const quote = await fetchQuote(prepared, signal);
  const result = presentQuote(quote, prepared.deadlineSeconds);
  issued.set(result, { quote, deadlineSeconds: prepared.deadlineSeconds });
  return result;
}

/** Submit a quote directly to Hedera testnet. A quote is single-use for execution. */
export async function executeQuotedSwap(
  quote: SwapQuote,
  options: {
    signer: SigningAccount;
    signal?: AbortSignal;
    onTransaction?: (update: TransactionUpdate) => void;
  },
): Promise<TransactionUpdate> {
  const prepared = issued.get(quote);
  if (!prepared)
    throw new Error("Get a fresh quote from quoteSwap before executing.");
  if (Date.now() >= Date.parse(quote.expiresAt))
    throw new Error("Quote deadline expired; get a fresh quote.");
  options.signal?.throwIfAborted();
  issued.delete(quote);
  const { executeSwap } = await import("./execute.js");
  options.signal?.throwIfAborted();
  return executeSwap(
    prepared.quote,
    options.signer,
    prepared.deadlineSeconds,
    options.signal,
    options.onTransaction,
  );
}

export function prepareSwap(request: SwapRequest) {
  const from = asset(request.from);
  const to = asset(request.to);
  routeFor(from, to);
  const exactOut = request.mode === "exact-out";
  const slippageBps = request.slippageBps ?? 50;
  const deadlineSeconds = request.deadlineSeconds ?? 180;
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 1000)
    throw new Error("Slippage must be 0–1000 basis points.");
  if (
    !Number.isInteger(deadlineSeconds) ||
    deadlineSeconds < 30 ||
    deadlineSeconds > 1200
  )
    throw new Error("Deadline must be 30–1200 seconds.");
  const value = amount(request.amount, exactOut ? to.decimals : from.decimals);
  return { from, to, exactOut, value, slippageBps, deadlineSeconds };
}

export async function fetchQuote(
  prepared: ReturnType<typeof prepareSwap>,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const result = await quote(
    prepared.from,
    prepared.to,
    prepared.value,
    prepared.exactOut,
    prepared.slippageBps,
  );
  signal?.throwIfAborted();
  return result;
}

export function presentQuote(q: Quote, deadlineSeconds: number): SwapQuote {
  return Object.freeze({
    from: q.from.symbol,
    to: q.to.symbol,
    mode: q.exactOut ? "exact-out" : "exact-in",
    amountIn: formatUnits(q.input, q.from.decimals),
    amountOut: formatUnits(q.output, q.to.decimals),
    minAmountOut: formatUnits(
      q.exactOut ? q.output : q.minimumOut,
      q.to.decimals,
    ),
    maxAmountIn: formatUnits(
      q.exactOut ? q.maximumIn : q.input,
      q.from.decimals,
    ),
    route: Object.freeze([
      q.from.symbol,
      ...q.route.tokens.slice(1, -1).map((token) => asset(token).symbol),
      q.to.symbol,
    ]),
    expiresAt: new Date((q.quotedAt + deadlineSeconds) * 1000).toISOString(),
  });
}
