# 03: Support token inputs and exact-output Manual Swaps

**What to build:** Use both quote modes across the remaining reviewed testnet pairs. Confirm and execute token-funded swaps without granting unlimited router allowance.

**Blocked by:** 02 — Confirm a Manual Swap using a Signing Session.

**Status:** resolved

Parent: [Manual SaucerSwap in the Debugger](../spec.md)

- [x] The Debugger can quote and confirm the reviewed pairs in both exact-input and exact-output modes, using the package's supported asset metadata rather than its own token catalog.
- [x] Exact-output confirmation shows the maximum spend; exact-input confirmation continues to show the minimum receive. Changing modes or other quote terms requires a new quote.
- [x] When the input is a token, the package approves only the amount required by the original quote before executing it. The Debugger does not manage SDK transactions or ask the user to approve each prerequisite separately.
- [x] Confirmed association or approval steps remain visible with their HashScan links if the swap later fails or its outcome is unknown. Execution neither extends the quote deadline nor retries an ambiguous submission.
- [x] Deterministic tests verify exact-output bounds, bounded allowance, prerequisite order, and preservation of transaction status on later failure or uncertainty.

## Answer

Both quote modes can use the reviewed testnet pools in either direction. The package handles association, bounded allowance and the original quoted swap, reporting each transaction separately. See [SaucerSwap in the Debugger](../../../docs/features/saucerswap-debugger.md) for the manual workflow. No live signed swap was performed.
