import { parseArgs } from "node:util";
import { verifyNetwork } from "./config/network.js";
import { asset, loadConfig } from "./config/testnet.js";
import { amount } from "./swap/amounts.js";
import { executeSwap } from "./swap/execute.js";
import { describeQuote, quote } from "./swap/quote.js";
import { runTrade } from "./trade/run.js";

const HELP = `Hedera TESTNET only. Defaults to a public quote; --execute signs transactions.
swap  --from HBAR --to SAUCE --amount 1 [--exact-out] [--execute | --dry-run]
trade --from HBAR --to SAUCE --amount 1 --count 3 --budget 3 --interval 60
      [--min-rate 40] [--execute | --dry-run]
Common: --slippage-bps 50 --deadline 180
Exact-out: --amount is OUTPUT units. Otherwise it is INPUT units.
Trade: --min-rate is minimum output/input, including slippage; count bounds checks.
See apps/saucerswap-bot/README.md.`;

async function main() {
  const credentials = loadConfig();
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      from: { type: "string" },
      to: { type: "string" },
      amount: { type: "string" },
      "exact-out": { type: "boolean" },
      execute: { type: "boolean" },
      "dry-run": { type: "boolean" },
      help: { type: "boolean" },
      "slippage-bps": { type: "string", default: "50" },
      deadline: { type: "string", default: "180" },
      count: { type: "string" },
      budget: { type: "string" },
      interval: { type: "string", default: "60" },
      "min-rate": { type: "string" },
    },
  });
  if (values.help) {
    console.log(HELP);
    return;
  }
  const command = positionals[0];
  if (!["swap", "trade"].includes(command ?? "") || positionals.length !== 1)
    throw new Error(HELP);
  if (values.execute && values["dry-run"])
    throw new Error("Choose --execute OR --dry-run.");
  if (!values.from || !values.to || !values.amount) throw new Error(HELP);
  const from = asset(values.from);
  const to = asset(values.to);
  const exactOut = values["exact-out"] ?? false;
  const input = amount(values.amount, exactOut ? to.decimals : from.decimals);
  const slippageBps = Number(values["slippage-bps"]);
  const deadlineSeconds = Number(values.deadline);
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 1000) {
    throw new Error("Slippage must be 0–1000 basis points.");
  }
  if (
    !Number.isInteger(deadlineSeconds) ||
    deadlineSeconds < 30 ||
    deadlineSeconds > 1200
  ) {
    throw new Error("Deadline must be 30–1200 seconds.");
  }
  if (values.execute && (!credentials.accountId || !credentials.privateKey)) {
    throw new Error(
      "--execute requires a funded testnet ACCOUNT_ID and PRIVATE_KEY in .env.",
    );
  }
  await verifyNetwork();
  if (command === "trade") {
    if (exactOut)
      throw new Error("The bounded trade loop supports exact-input only.");
    if (!values.count || !values.budget)
      throw new Error("trade requires explicit --count and --budget.");
    const controller = new AbortController();
    process.once("SIGINT", () => controller.abort());
    process.once("SIGTERM", () => controller.abort());
    await runTrade({
      from,
      to,
      input,
      slippageBps,
      deadlineSeconds,
      credentials,
      execute: values.execute ?? false,
      policy: {
        count: Number(values.count),
        intervalSeconds: Number(values.interval),
        budget: amount(values.budget, from.decimals),
        minimumRate: values["min-rate"],
      },
      signal: controller.signal,
    });
  } else {
    if (values.count || values.budget || values["min-rate"])
      throw new Error("Trade-only options passed to swap.");
    const q = await quote(from, to, input, exactOut, slippageBps);
    console.log(
      JSON.stringify({
        execute: values.execute ?? false,
        ...describeQuote(q),
        deadline: new Date((q.quotedAt + deadlineSeconds) * 1000).toISOString(),
      }),
    );
    if (values.execute) await executeSwap(q, credentials, deadlineSeconds);
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown failure";
  const advice = /Too little received|Too much requested/i.test(message)
    ? " Slippage limit exceeded: get a fresh quote; do not blindly raise tolerance."
    : /TOKEN_NOT_ASSOCIATED/i.test(message)
      ? " Missing HTS association (account or deployed router)."
      : /CONTRACT_REVERT_EXECUTED/i.test(message)
        ? " Inspect the logged transaction on HashScan for slippage, deadline, association, or liquidity failure."
        : "";
  console.error(`${message}${advice}`);
  process.exitCode = 1;
});
