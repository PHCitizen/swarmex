# `@swarmex/saucerswap`

TypeScript source package for SaucerSwap V2 on **Hedera testnet**. Import from
`@swarmex/saucerswap` in a TypeScript-aware app (for example, Vite or `tsx`).
There is no library build step, backend, or environment-variable setup.

```ts
import { quoteSwap } from "@swarmex/saucerswap";

const quote = await quoteSwap({ from: "HBAR", to: "SAUCE", amount: "0.01" });
console.log(quote.amountOut, quote.minAmountOut, quote.expiresAt);
```

- **`quoteSwap(request, signal?)`** gets a read-only quote. Amounts are decimal
  strings, not integer base units. `amount` is paid by default (`exact-in`),
  or received with `mode: "exact-out"`. Slippage defaults to 50 basis points
  and the deadline to 180 seconds. Quotes verify routes before returning.
- **`executeQuotedSwap(quote, { signer, signal?, onTransaction? })`** submits
  the quote and returns the confirmed swap transaction and its HashScan link.
  Pass the original quote object, not its serialized form. Once passed for
  submission, a quote cannot be reused. The package handles token association,
  bounded allowance, signing, and receipt checks. Use `onTransaction` to record
  IDs before the receipt so an uncertain submission is still inspectable.
- **`runTradingPlan(plan, { signer?, signal?, onUpdate? })`** checks fresh
  exact-input quotes on a schedule. Set a `count` (1–100), `intervalSeconds`
  (15–86400), `budget` in input-token units (excluding fees), and optionally a
  `minimumRate` in protected output units per input unit. Without a signer it
  reports what would be traded and sends nothing. With a signer, an error
  stops the plan; it never automatically retries a failed or uncertain swap.

A signer is `{ accountId, privateKey }` for a dedicated funded testnet account.
The caller owns key storage, job lifecycle, and logging. The package does not
save credentials or resume trading. Aborting prevents future submissions; a
transaction already sent can still settle. Use only testnet keys.

Supported tokens are HBAR, WHBAR, SAUCE, and the listed test USDC, using fixed
reviewed routes. See the [feature notes](../../docs/features/saucerswap-testnet-bot.md)
for scope, testnet funding, and fee requirements.
