# 04: Auto-execute PASS swaps for opted-in wallets

**What to build:** Let wallet users enable **Allow agent to auto-spend based on rules** so live `PASS` quotes can submit automatically while `REVIEW_REQUIRED` stays manual.

**Blocked by:** [03: Confirm Ward-reviewed swaps manually in chat](03-confirm-ward-reviewed-swaps-manually.md).

**Status:** resolved

- [x] The user-controlled setting is off by default and scoped to the selected Hedera testnet wallet. Signing credentials or model tools cannot enable it. The UI explains the setting and Ward remains the sole interpreter of the rules, without a separate spend cap.
- [x] With auto-spend on, a live `PASS` uses the existing transaction flow without a click. With it off, `PASS` keeps manual confirmation and is not promoted if permission is enabled later. `REVIEW_REQUIRED` always stays manual and `REJECT` never creates a swap.
- [x] An eligible automatic entry waits internally if the wallet already has a running chat or Council attempt. Before submitting, recheck the exact quote, wallet and signing context, Ward’s rules, and permission. A failed check shows why the attempt was skipped, without silently re-quoting, retrying, or moving it to manual review.
- [x] Chat distinguishes waiting, skipped, and transaction outcomes and keeps applicable HashScan links. Automatic attempts are single-use, including duplicate results and unknown outcomes, and do not replay after reload.
- [x] Headless tests cover the verdict/permission table, successful queue handoff, expiry, rule changes, opt-in revocation, and switching wallets or credentials. Update the existing Trade Council, chat, agent tools, and Settings documentation for the shipped behavior.

## Answer

Added per-wallet `autoSpend` persistence (`swarmex.council-auto-spend.v1:<accountId>`), `isAutoSpendEnabled`, `subscribe`, and read-only `autoSpendPolicy` in `apps/web/src/settings/app-settings.ts`, exposed via the **Allow agent to auto-spend based on rules** control in `apps/web/src/settings/settings-control.tsx` and wired into `SwapEntries` in `apps/web/src/main.tsx`. `SigningSession.update` avoids spurious state notifications when credentials do not change, `reviewRecommendation` (`apps/web/src/game/council/risk-review.ts`) attaches the evaluated `rules` to `PASS` outcomes, and `SwapSession` + `SwapEntries` (`apps/web/src/swap/swap-session.ts`, `apps/web/src/swap/swap-entries.ts`) implement single-use automatic `PASS` execution with per-wallet serialization, pre-submission rechecks (quote expiry, wallet and signing context, Ward rules, and opt-in), `waiting`/`skipped` states without manual fallback, and non-replay on `leavePage`/reload. Updated `presentChatSwap`, `ChatSwapPanel`, `SwapDelivery`, and the Trade Council, Council chat, agent tools, and browser settings docs.
