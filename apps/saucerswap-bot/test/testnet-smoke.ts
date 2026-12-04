import assert from "node:assert/strict";
import { verifyNetwork } from "../src/config/network.js";
import { asset, loadConfig } from "../src/config/testnet.js";
import { amount } from "../src/swap/amounts.js";
import { plan } from "../src/swap/plan.js";
import { describeQuote, quote } from "../src/swap/quote.js";

// Read-only live probes. Never imports or invokes execution.
loadConfig();
await verifyNetwork();
for (const [fromSymbol, toSymbol] of [
  ["HBAR", "SAUCE"],
  ["SAUCE", "HBAR"],
  ["SAUCE", "USDC"],
  ["USDC", "SAUCE"],
  ["WHBAR", "SAUCE"],
  ["HBAR", "USDC"],
] as const) {
  const from = asset(fromSymbol);
  const to = asset(toSymbol);
  for (const exactOut of [false, true]) {
    const q = await quote(
      from,
      to,
      amount("0.01", exactOut ? to.decimals : from.decimals),
      exactOut,
    );
    assert(q.input > 0n && q.output > 0n);
    assert(q.minimumOut <= q.output && q.maximumIn >= q.input);
    plan(q, "0x0000000000000000000000000000000000000002", 180);
    console.log(
      JSON.stringify({ check: "live-quote-ok", ...describeQuote(q) }),
    );
  }
}
console.log(
  "PASS: 12 live testnet quotes and encoded swap plans; no transactions submitted.",
);
