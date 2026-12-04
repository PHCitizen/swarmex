import assert from "node:assert/strict";
import { quoteSwap } from "@swarmex/saucerswap";

for (const [from, to] of [
  ["HBAR", "SAUCE"],
  ["SAUCE", "HBAR"],
  ["SAUCE", "USDC"],
  ["USDC", "SAUCE"],
  ["WHBAR", "SAUCE"],
  ["HBAR", "USDC"],
] as const) {
  for (const mode of ["exact-in", "exact-out"] as const) {
    const q = await quoteSwap({ from, to, amount: "0.01", mode });
    assert(Number(q.amountIn) > 0 && Number(q.amountOut) > 0);
    assert(Number(q.minAmountOut) <= Number(q.amountOut));
    assert(Number(q.maxAmountIn) >= Number(q.amountIn));
    console.log(JSON.stringify({ check: "live-quote-ok", ...q }));
  }
}
console.log("PASS: 12 live testnet quotes; no transactions submitted.");
