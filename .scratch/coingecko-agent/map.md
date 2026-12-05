# CoinGecko wallet review map

## Notes

- [Spec](spec.md)
- [Post-review findings and decisions](review-fixes.md)
- Integration branch: `integrate/coingecko-agent`

## Decisions-so-far

- [01: Review HBAR in chat](issues/01-review-hbar-in-chat.md) — explicit review intent gates a read-only HBAR exit assessment and shared market snapshot (`5185092`).

- [05](issues/05-handle-coingecko-refresh-failures.md) — Preserve labeled stale data until the one-hour cutoff (`baffbd0`).

- [02](issues/02-expand-wallet-signal-coverage.md) — Extend the Decision Report to reviewed Hedera testnet assets (`c0d1a0a`).

- [03](issues/03-review-candidates-with-coingecko-agent.md) — Make validated reviewer verdicts authoritative for BUY (`80472c4`).

- [04](issues/04-scope-review-memory-by-agent-and-account.md) — Persist bounded notes in a scoped, reviewer-only browser store (`133800c`).

## Fog

- None recorded.
