# SaucerSwap testnet bot

## Browser swap desk

Open `/prototype/saucerswap` with `pnpm prototype`. The swap-first desk
(prototype A) is the selected layout. **Get live testnet quote** is read-only
and needs no credentials. **Confirm testnet swap** submits one swap using the
original live quote, without starting the bot or fetching a new price. The
confirmation shows the minimum receive amount (exact input) or maximum spend
(exact output), excluding fees. Demo prices cannot be executed. Editing swap
settings or reaching the quote deadline requires a new quote.

The manual swap and bot share the same testnet signing fields. Only one signing
operation runs at a time. A manual swap may submit a token association or
allowance approval before the swap. Session activity shows HashScan links for
submitted transactions. If confirmation fails, check those links before
requesting another quote and trying again.

**Start live testnet bot** runs the shared trade loop in the browser. The page
gets a fresh testnet quote each check, signs with the dedicated testnet key
entered by the user, and submits directly to Hedera's testnet nodes using
the browser SDK. No Swarmex API, wallet connection, or frontend `.env` is
needed. The account ID can be remembered; the key is kept only in memory.
Never enter a mainnet key.

Each page permits one active job with 1–10 exact-input checks and intervals
of 15–86400 seconds. The input budget must cover amount × checks and excludes
fees. A target rate uses the slippage-protected output. Closing, leaving, or
reloading the page stops future submissions; a transaction already sent may
still settle. Jobs are not resumed, and background tabs may run late.

## Scope

[`@swarmex/saucerswap`](../../packages/saucerswap/README.md) is a source-only
TypeScript package used by the browser. It submits from a dedicated Hedera
testnet account, not from HashPack. Mainnet execution and mainnet API calls are
out of scope.

## Required behavior

- Quote and swap HBAR/token and token/token pairs programmatically.
- Use official, source-cited deployments and contract interfaces.
- Expose exact-input/exact-output amounts, slippage limits, and deadlines.
- Keep quotes read-only; require explicit confirmation before signing.
- Associate the receiving HTS token before a swap and approve only the required
  input amount, without unlimited allowances.
- Log transaction IDs and HashScan testnet links, including submitted transactions
  whose receipts fail.
- Provide a bounded DCA/target-rate trade loop, with no blind swap retries after
  an ambiguous submission outcome.
- Fail clearly on unavailable routes, insufficient funds, missing associations,
  expired deadlines, and slippage failures.

Pool/liquidity management and SAUCE/xSAUCE staking are optional follow-up work,
not prerequisites for the swap/trade implementation.

## Validation agreement

Automated tests cover core decisions and submission handling with mocked
network calls. The package smoke test passed 12 live read-only quotes.
Independent Chromium testing of the swap desk verified live exact-in and
exact-out quotes, and a below-target check that cleared the key field and
submitted no transactions. A signed manual browser swap still needs end-to-end
validation with a dedicated funded testnet account.

## Research

See [official-source findings](../research/saucerswap-testnet.md).

## Implementation boundary

The first implementation uses V2 with fixed reviewed routes among HBAR/WHBAR,
SAUCE and the listed test USDC. It supports exact-input and exact-output swaps,
using free Mirror Node simulations for quotes and Hedera SDK transactions for
execution. Ethers is used for ABI encoding only, keeping native HBAR payable units
explicit and supporting both ED25519 and ECDSA testnet accounts.

Token/token routes pass through WHBAR. Each quote checks pool identity against
the V2 factory and the Mirror Node's CREATE2 EVM alias. There is no best-route
optimizer or arbitrary-token support. This reduces the first execution surface
and avoids relying on mutable, duplicate-symbol token metadata.

Trade loops require a check count, interval and input budget. A target rate is
output units per input unit, evaluated against slippage-protected output. Errors
stop the loop; process restarts do not restore a budget or retry prior swaps.

Fund the testnet account with test HBAR. Execution requires a conservative
reserve of 5 HBAR per transaction (swap plus any needed association and approval),
not an estimate of actual fees. The balance check uses the Mirror Node account
snapshot because the testnet consensus balance query can return `BUSY`. The
snapshot can lag after funding, so wait for it to update if needed. Association
and approval can incur fees even if the swap fails.
