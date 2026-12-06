# 04: Auto-execute PASS swaps for opted-in wallets

**What to build:** Let wallet users enable **Allow agent to auto-spend based on rules** so live `PASS` quotes can submit automatically while `REVIEW_REQUIRED` stays manual.

**Blocked by:** [03: Confirm Ward-reviewed swaps manually in chat](03-confirm-ward-reviewed-swaps-manually.md).

**Status:** ready-for-agent

- [ ] The user-controlled setting is off by default and scoped to the selected Hedera testnet wallet. Signing credentials or model tools cannot enable it. The UI explains the setting and Ward remains the sole interpreter of the rules, without a separate spend cap.
- [ ] With auto-spend on, a live `PASS` uses the existing transaction flow without a click. With it off, `PASS` keeps manual confirmation and is not promoted if permission is enabled later. `REVIEW_REQUIRED` always stays manual and `REJECT` never creates a swap.
- [ ] An eligible automatic entry waits internally if the wallet already has a running chat or Council attempt. Before submitting, recheck the exact quote, wallet and signing context, Ward’s rules, and permission. A failed check shows why the attempt was skipped, without silently re-quoting, retrying, or moving it to manual review.
- [ ] Chat distinguishes waiting, skipped, and transaction outcomes and keeps applicable HashScan links. Automatic attempts are single-use, including duplicate results and unknown outcomes, and do not replay after reload.
- [ ] Headless tests cover the verdict/permission table, successful queue handoff, expiry, rule changes, opt-in revocation, and switching wallets or credentials. Update the existing Trade Council, chat, agent tools, and Settings documentation for the shipped behavior.
