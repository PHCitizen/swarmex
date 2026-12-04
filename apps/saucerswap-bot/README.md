# SaucerSwap programmatic bot — Hedera testnet

V2 swaps and a bounded DCA/target-rate loop. No browser clicks or HashPack signing
are required. **Quote-only by default; `--execute` explicitly enables signing.**

**Validation:** 26 automated core/execution-path/network tests and 12 live read-only testnet
quotes passed on 2026-12-04. No funded transaction was submitted. Actual signed
swap validation is **pending**, per the user's quote-only validation choice.

## Setup

From the repository root, use its Node.js/pnpm versions:

```sh
pnpm install --frozen-lockfile
cp apps/saucerswap-bot/.env.example apps/saucerswap-bot/.env
chmod 600 apps/saucerswap-bot/.env
```

Quotes work without an account or private key. For execution, create a **separate
testnet account** and obtain test HBAR from <https://portal.hedera.com>. Edit the
ignored `apps/saucerswap-bot/.env` locally:

```dotenv
NETWORK=testnet
ACCOUNT_ID=0.0.YOUR_TESTNET_ACCOUNT
PRIVATE_KEY=YOUR_TESTNET_PRIVATE_KEY
```

Use raw hex or DER private keys for single-key ED25519/ECDSA accounts. The bot
checks the key against the testnet account's public key. Multisig accounts and
HashPack/WalletConnect signing are not supported. Do not paste keys into chat,
commit them, or reuse a mainnet key. A key's prior use on mainnet cannot be detected
by this program; **all configured endpoints and the SDK client are testnet-only**.
`NETWORK` values other than `testnet` are rejected.

## Quote and swap

Run commands below from the repository root. Amounts are human decimal strings;
`--slippage-bps 50` means 0.5%. Deadlines default to 180 seconds, anchored to the
quote, and include time spent associating/approving.

```sh
# Public dry-run: spend exactly 0.01 HBAR.
pnpm --filter @swarmex/saucerswap-bot swap --from HBAR --to SAUCE --amount 0.01 --dry-run

# Exact-output quote: receive exactly 1 SAUCE, with bounded maximum HBAR input.
pnpm --filter @swarmex/saucerswap-bot swap --from HBAR --to SAUCE --amount 1 --exact-out

# Token -> HBAR: internally unwrap WHBAR atomically.
pnpm --filter @swarmex/saucerswap-bot swap --from SAUCE --to HBAR --amount 1

# Token -> token: the allowlisted route uses WHBAR as the intermediate.
pnpm --filter @swarmex/saucerswap-bot swap --from SAUCE --to USDC --amount 1

# SIGNED transaction: only after reviewing a dry-run and funding a testnet account.
pnpm --filter @swarmex/saucerswap-bot swap --from HBAR --to SAUCE --amount 0.01 --slippage-bps 50 --deadline 180 --execute
```

`--amount` means **input** unless `--exact-out` is present, when it means **output**.
Slippage is restricted to 0–1000 bps; deadlines to 30–1200 seconds.
Quotes include the route, token-association requirement and allowance spender.
Dry-run obtains a **QuoterV2 simulation**, not a full wallet-specific swap
simulation; it does not prove balances, allowances, gas adequacy or settlement.

### Supported identities and routes

| CLI asset | Testnet HTS ID | Decimals | Meaning |
| --- | --- | --- | --- |
| HBAR | WHBAR `0.0.15058` in paths | 8 | Native HBAR input/output |
| WHBAR | `0.0.15058` | 8 | Actual HTS token, not native HBAR |
| SAUCE | `0.0.1183558` | 6 | Official test SAUCE |
| USDC | `0.0.5449` | 6 | SaucerSwap-listed test token, **not real USD** |

Numeric IDs above are accepted and mean HTS tokens; use `HBAR` explicitly for
native HBAR. Duplicate symbol `USDC` on other IDs is not accepted. Arbitrary token
IDs, custom-fee assets, same-token swaps and wrap-only operations are not supported.
The two pools are `0.0.2661057` (WHBAR/SAUCE) and `0.0.9283328` (USDC/WHBAR), both
fee tier 3000. Each quote verifies pool identity against the V2 factory and
Mirror Node EVM alias. This is a fixed reviewed route, **not a best-price router**.

Test SAUCE/USDC can be acquired by swapping test HBAR through these contracts;
there is no verified token faucet or testnet UI switch in this deliverable.

### Execution sequence and safety

1. Verify testnet RPC chain ID 296; validate testnet account/key.
2. Check HBAR and input-token balances. Reserve up to **5 HBAR per transaction**
   (up to three transactions: association, approval, swap); this is a conservative
   reserve, **not an estimate of actual fees**. Swap gas limit is 2,000,000.
3. Associate the output HTS token if missing. Native HBAR needs no association.
4. Approve the executing router for the exact input or exact-output maximum.
5. Submit the original bounded swap. HBAR input includes `refundETH`; HBAR output
   uses router custody plus `unwrapWHBAR` in the **same** multicall.

SDK payable amounts are explicitly constructed from tinybars. ABI WHBAR amounts
use 8 decimals; they are never accidentally passed as 18-decimal RPC values.
No direct calls or allowances to the vulnerable standalone WHBAR wrapping contract.

Association/approval are separate transactions and incur fees even if the swap
later fails. Exact-output swaps or failed swaps can leave a **bounded residual
router allowance**; inspect/revoke it in a compatible testnet wallet if stopping.
The bot replaces that allowance with a bounded amount before every token swap.

Every submission logs its transaction ID and
`https://hashscan.io/testnet/transaction/<transaction-id>` **before** awaiting its
receipt, so failed or uncertain submissions remain inspectable.

## Automated trades

The loop supports exact-input only, at most 100 checks, with an explicit input
budget. No background service, persisted schedule, or automatic restart.

```sh
# DCA dry-run: three 0.01 HBAR purchases, 60 seconds between completed iterations.
pnpm --filter @swarmex/saucerswap-bot trade --from HBAR --to SAUCE --amount 0.01 --count 3 --budget 0.03 --interval 60

# Buy SAUCE only if protected output is at least 40 SAUCE per HBAR.
pnpm --filter @swarmex/saucerswap-bot trade --from HBAR --to SAUCE --amount 0.01 --count 3 --budget 0.03 --interval 60 --min-rate 40

# Sell SAUCE only if protected output is at least 0.02 HBAR per SAUCE.
pnpm --filter @swarmex/saucerswap-bot trade --from SAUCE --to HBAR --amount 1 --count 3 --budget 3 --interval 60 --min-rate 0.02
```

Add `--execute` to trade commands to sign. Each eligible check can execute one
swap; `--count` bounds **checks**, not guaranteed fills. `--min-rate` is output
units per input unit, using the **slippage-protected minimum**, not USD or a spot
price. Skipped checks spend nothing. Budget excludes fees; ensure sufficient HBAR.
Restarting starts a new budget—do not use this as unattended production trading.

Ctrl+C/SIGTERM stops further submissions; an already submitted transaction cannot
be cancelled. Any error stops the loop. There is no application-level retry after
an uncertain transaction; inspect HashScan before running again.

## Errors

- **Insufficient balance:** fund test HBAR, acquire the input test token, and retain
  the maximum fee reserve. Mirror token balances can lag recent receipts.
- **Token not associated:** the bot explicitly associates the output token.
  Deployed router/quoter associations are owner-controlled; arbitrary tokens
  cannot be repaired by associating only the user's account.
- **Slippage / `Too little received` / `Too much requested`:** get a fresh quote
  and review price/liquidity; never blindly increase tolerance.
- **Expired deadline:** rerun to obtain a new quote. Approval never extends it.
- **`CONTRACT_REVERT_EXECUTED`:** inspect the logged HashScan transaction for
  association, slippage, deadline, gas or liquidity details.
- **429 / timeout / uncertain receipt:** the process stops. Public services have
  shared rate limits; inspect any logged transaction before restarting.

## Validation

```sh
pnpm --filter @swarmex/saucerswap-bot typecheck
pnpm --filter @swarmex/saucerswap-bot test
pnpm --filter @swarmex/saucerswap-bot smoke
```

Core tests cover integer units, slippage rounding, reversed exact-output paths,
native refund/unwrap plans, fees, key matching, target-rate decisions and safety.
Smoke tests perform 12 live exact-in/out quotes and encode plans, **without
signing**, across HBAR/SAUCE, SAUCE/HBAR, SAUCE/USDC, USDC/SAUCE, WHBAR/SAUCE
and HBAR/USDC.

For a future funded smoke test: use a dedicated testnet account; dry-run and
execute a 0.01 HBAR→SAUCE swap; inspect its receipt and output balance; quote and
execute a small SAUCE→HBAR swap; then test SAUCE→USDC and one exact-output swap.
Retain transaction IDs and balances as evidence before declaring execution tested.

## Structure and scope

```text
src/config/   Testnet endpoints, credentials and token identities
src/swap/     Reviewed ABIs, routes, quotes, pure plans and SDK execution
src/trade/    Bounded strategy and execution loop
src/pool/     Deferred liquidity-management scope
src/stake/    Deferred staking scope
test/         Core tests and opt-in live read-only smoke test
```

Pool add/remove, SAUCE/xSAUCE stake/unstake/claims, frontend WalletConnect and V1
execution are **not implemented**. See
[source-cited research](../../docs/research/saucerswap-testnet.md) for verified
V1/V2 deployments, position-manager details and official documentation links.
