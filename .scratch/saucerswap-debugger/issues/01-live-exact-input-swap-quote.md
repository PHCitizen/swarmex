# 01: Get a live exact-input Swap Quote

**What to build:** From the dev-only Debugger, get a live Hedera testnet quote for spending HBAR on a supported token without providing credentials or running the demo.

**Blocked by:** None (can start immediately).

**Status:** resolved

Parent: [Manual SaucerSwap in the Debugger](../spec.md)

- [x] The Debugger gets supported assets and read-only quotes from a private SaucerSwap workspace package through an explicit testnet client. Network and deployment details stay in the package.
- [x] The user can enter a decimal input amount and see the quoted output, minimum receive, route, and expiry. Invalid requests and unavailable routes produce useful feedback.
- [x] Editing the quote terms invalidates the previous quote; a response for superseded terms cannot replace the current quote. Expired quotes are not actionable.
- [x] The Debugger needs neither credentials nor synthetic events to get a quote. Do not import the standalone prototype route, demo quote flow, bot code, or bot-specific documentation.
- [x] Deterministic tests at the package and web logic interfaces verify quote values, read-only behavior, and stale-response handling.

## Answer

The Debugger supports live exact-input quotes from HBAR to SAUCE or USDC. The package and web logic tests, full suite, typecheck, and production build passed. A read-only HBAR-to-SAUCE quote was verified against testnet; no signing or transaction submission was added.
