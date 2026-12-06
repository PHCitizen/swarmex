# 01: Keep multiple chat swaps without replacing a quote

**What to build:** Let users prepare more than one manual testnet swap in chat, select one at a time, and review or confirm it without losing the others.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Two manual requests create independent swap entries. Chat exposes a selector and one entry’s quote, controls, or outcome at a time. New entries do not change an existing selection or invalidate its pending confirmation.
- [ ] Confirming an entry authorizes one attempt for that entry’s exact live quote and signing wallet, with the existing review, fee disclosure, and transaction outcomes. Browsing entries never authorizes a swap.
- [ ] Quote expiry and signing changes invalidate the affected confirmation; a second entry cannot submit for the same testnet wallet while an attempt is running. Existing manual swaps remain human-confirmed.
- [ ] Headless swap and chat tests prove independent state, selection data, exact-entry confirmation, expiry, signing changes, and exclusion between concurrent same-wallet submissions.
