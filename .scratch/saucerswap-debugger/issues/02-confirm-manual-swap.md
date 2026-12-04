# 02: Confirm a Manual Swap using a Signing Session

**What to build:** Use Swap Settings to enter a dedicated testnet account and key, then explicitly confirm an HBAR-funded Manual Swap in the Debugger. See what each transaction did or what still needs to be checked on testnet.

**Blocked by:** 01 — Get a live exact-input Swap Quote.

**Status:** ready-for-agent

Parent: [Manual SaucerSwap in the Debugger](../spec.md)

- [ ] Swap Settings keeps a masked key in page memory only, separate from completion settings. The key never reaches storage, URLs, network requests, logs, errors, or events. The non-secret account ID may be remembered.
- [ ] Confirmation shows the testnet signing account, minimum receive, and possible prerequisite transactions and fees. Changing the account invalidates the confirmation, not an unexpired quote.
- [ ] Confirm captures the quote and credentials for one attempt. Only one signing attempt can run at a time. The package rejects expired, copied, consumed, and different-client quotes rather than repricing or extending them.
- [ ] The package handles receiving-token association if needed and submits the swap. The Debugger shows transaction step, ID, and HashScan link for each submission it reports, including on uncertain outcomes.
- [ ] The Debugger distinguishes confirmed success, definitive failure, and **Outcome unknown**. A later error does not hide confirmed prerequisite transactions. There is no automatic retry after an ambiguous submission.
- [ ] Clear key prevents new attempts but does not interrupt an already confirmed attempt. Closing the Debugger preserves the Signing Session and status. Page exit clears the session, makes a best-effort stop of steps not yet submitted, and never resumes the attempt.
- [ ] Behavioral tests cover credential lifetime, confirmation, captured credentials, duplicate submission protection, and receipt outcomes without requiring a funded account or a live signed transaction.
