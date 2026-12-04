# SaucerSwap testnet bot

## Current frontend prototype

The feature is now exposed as a throwaway frontend page at
`/prototype/saucerswap`, started with `pnpm prototype`. The original CLI remains
an independent reference; no signing or secret-handling code is imported into
the browser.

Three layouts (`?variant=A|B|C`) compare a swap desk, an automation-first workbench,
and a guided flow. Live quotes use the verified V2 testnet QuoterV2; simulated
swaps and paper-bot ticks only update local memory. Paper ticks always use
explicitly fictional rates, even after a live quote. The UI never associates,
approves, signs, or submits a transaction. A state inspector exposes the current
inputs, quote source, bot progress and activity.

The layout verdict is not yet decided. See the
[prototype review issue](../../.scratch/saucerswap-frontend-prototype/issues/01-choose-layout.md)
for the question and later capture/cleanup plan.

## Scope

A standalone Node.js/TypeScript workspace in `apps/saucerswap-bot`, separate from
the browser demo. It submits transactions from a dedicated Hedera testnet account,
not from HashPack. Mainnet execution and mainnet API calls are out of scope.

## Required behavior

- Quote and swap HBAR/token and token/token pairs programmatically.
- Use official, source-cited deployments and contract interfaces.
- Expose exact-input/exact-output amounts, slippage limits, and deadlines.
- Default to quote-only mode. Only an explicit execution flag may sign transactions.
- Associate the receiving HTS token before a swap and approve only the required
  input amount, without unlimited allowances.
- Keep `ACCOUNT_ID`, `PRIVATE_KEY`, and `NETWORK=testnet` in an ignored `.env`.
- Log transaction IDs and HashScan testnet links, including submitted transactions
  whose receipts fail.
- Provide a bounded DCA/target-rate trade loop, with no blind swap retries after
  an ambiguous submission outcome.
- Fail clearly on unavailable routes, insufficient funds, missing associations,
  expired deadlines, and slippage failures.

Pool/liquidity management and SAUCE/xSAUCE staking are optional follow-up work,
not prerequisites for the swap/trade implementation.

## Validation agreement

The user selected **quote-only validation** because no funded testnet account is
configured in this workspace. Validate core decisions with automated tests and
exercise read-only quotes against live Hedera testnet contracts. Do not describe
this as a successfully executed on-chain swap. Signed swap validation remains
pending until a dedicated funded testnet account is supplied.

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

See the [bot README](../../apps/saucerswap-bot/README.md) for commands, execution
preconditions, stretch-goal exclusions and the funded validation procedure.
