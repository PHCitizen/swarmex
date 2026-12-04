import { address, TESTNET } from "../config/testnet.js";
import { router } from "./contracts.js";
import type { Quote } from "./quote.js";
import { packedPath } from "./routes.js";

export function plan(
  q: Quote,
  recipient: string,
  deadlineSeconds: number,
  now = Math.floor(Date.now() / 1000),
) {
  if (
    !Number.isInteger(deadlineSeconds) ||
    deadlineSeconds < 30 ||
    deadlineSeconds > 1200
  ) {
    throw new Error("Deadline must be 30–1200 seconds.");
  }
  // Anchor to the quote, not to completion of approvals. Never widen a stale quote.
  const deadline = q.quotedAt + deadlineSeconds;
  if (now >= deadline)
    throw new Error("Quote deadline expired; request a fresh quote.");
  const swapRecipient = q.to.native ? address(TESTNET.router) : recipient;
  const data = q.exactOut
    ? router.encodeFunctionData("exactOutput", [
        {
          path: packedPath(q.route, true),
          recipient: swapRecipient,
          deadline,
          amountOut: q.output,
          amountInMaximum: q.maximumIn,
        },
      ])
    : router.encodeFunctionData("exactInput", [
        {
          path: packedPath(q.route, false),
          recipient: swapRecipient,
          deadline,
          amountIn: q.input,
          amountOutMinimum: q.minimumOut,
        },
      ]);
  const calls = [data];
  if (q.from.native) calls.push(router.encodeFunctionData("refundETH"));
  if (q.to.native) {
    calls.push(
      router.encodeFunctionData("unwrapWHBAR", [
        q.exactOut ? q.output : q.minimumOut,
        recipient,
      ]),
    );
  }
  return {
    data:
      calls.length === 1
        ? data
        : router.encodeFunctionData("multicall", [calls]),
    payableTinybars: q.from.native ? (q.exactOut ? q.maximumIn : q.input) : 0n,
    allowance: q.from.native ? 0n : q.exactOut ? q.maximumIn : q.input,
    deadline,
  };
}
