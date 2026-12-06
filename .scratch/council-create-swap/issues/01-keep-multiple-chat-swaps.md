# 01: Keep multiple chat swaps without replacing a quote

**What to build:** Let users prepare more than one manual testnet swap in chat, select one at a time, and review or confirm it without losing the others.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Two manual requests create independent swap entries. Chat exposes a selector and one entry’s quote, controls, or outcome at a time. New entries do not change an existing selection or invalidate its pending confirmation.
- [x] Confirming an entry authorizes one attempt for that entry’s exact live quote and signing wallet, with the existing review, fee disclosure, and transaction outcomes. Browsing entries never authorizes a swap.
- [x] Quote expiry and signing changes invalidate the affected confirmation; a second entry cannot submit for the same testnet wallet while an attempt is running. Existing manual swaps remain human-confirmed.
- [x] Headless swap and chat tests prove independent state, selection data, exact-entry confirmation, expiry, signing changes, and exclusion between concurrent same-wallet submissions.

## Answer

Chat owns a page-local collection of swap entries, each using the existing manual swap flow. Selection only changes which entry is displayed. The execution slot is shared by all testnet attempts for the same account, including the Debugger. See [Orchestrator chat](../../../docs/features/council-chat.md).
