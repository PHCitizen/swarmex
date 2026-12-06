# 04: Turn the surviving signal into an informational quote

**What to build:** Give Tess a visible Portfolio Manager role. She turns the surviving signal into a single informational market quote or explains why there is no trade.

**Blocked by:** 02: Narrow up to three signals to one

**Status:** resolved

- [x] Only Tess reads holdings and balances for the selected Hedera testnet wallet. Use HBAR, WHBAR, SAUCE, and testnet USDC only.
- [x] Tess chooses the counterpart token without changing the signal: BUY places the signal asset on the output side; SELL places it on the input side.
- [x] Before quoting, validate actual token identity and precision and require a positive input amount strictly below the selected wallet’s balance of that token. There is no user-set cap.
- [x] Use a quote-only adapter, initially with one candidate. Accept only a live quote that matches its requested pair and amount. Tess states action, pair, input amount, rationale, and quote expiry, or speaks NO_TRADE if she declines, market data is unusable, balances cannot be read, or no usable quote exists.
- [x] Ignore pending results on a wallet switch, including switching away and back, or after Tess’s stage times out. Disclose the wallet data this automatic role may send to the model, without sending account identifiers or credentials.
- [x] Headless tests cover buy/sell orientation, the strict balance check, quote validity, wallet changes and late results. Nothing is prefilled, reviewed for authorization, confirmed, signed, submitted, or executed.

Spec: [Trade Council](../spec.md).

## Answer

Added Tess as a visible Portfolio Manager Character on the floor (`frontdeskTables.BTC` / `councilChairs.Tess`) and Council roster (`apps/web/src/game/building/building.ts`, `apps/web/src/game/character/character.ts`, `apps/web/src/game/character/character-art.ts`, `apps/web/src/game/game.ts`). Implemented the portfolio stage (`apps/web/src/game/council/portfolio-manager.ts`, `apps/web/src/game/council/role-completion.ts`, `apps/web/src/game/council/council.ts`, `apps/web/src/game/council/trade-debate.ts`) so only Tess reads selected Hedera testnet wallet balances (`HBAR`, `WHBAR`, `SAUCE`, and `USDC` only, never sending account IDs, signing keys, or unsupported tokens to the model), validates orientation (`BUY` output / `SELL` input), distinct underlying token IDs, decimal precision, and positive input strictly below balance before calling a quote-only SaucerSwap adapter (`apps/web/src/main.tsx`), accepts only live matching `exact-in` quotes, re-checks market freshness and expiry before finalizing, speaks the quote details or `NO_TRADE`, and immediately cancels and ignores late results on wallet switches (including switching away and back) or stage timeout. Added `councilWalletDisclosure` to Council Settings (`apps/web/src/settings/app-settings.ts`, `apps/web/src/settings/settings-control.tsx`). Verified with headless tests in `apps/web/tests/trade-council.spec.ts`, Settings disclosure test in `apps/web/tests/signing-session.spec.ts`, `pnpm typecheck`, and the full `pnpm test` suite.
