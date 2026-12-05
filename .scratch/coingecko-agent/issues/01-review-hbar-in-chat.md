# 01: Review HBAR in chat

**What to build:** Let a user ask the main chat to review their selected Hedera testnet wallet with CoinGecko. The chat delegates to a browser review that reports a deterministic HBAR SELL or `NO_SIGNAL` with reasons. It does not run an AI risk review or approve a BUY yet.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] An explicit request in the current chat turn runs the review. Ordinary Council questions, quoted Character dialogue, and prior recommendations do not trigger a review or swap.
- [x] The API serves a validated BTC and HBAR snapshot containing the observation timestamp, current price, volume, market cap, FDV, and completed daily closes. It takes no wallet input; the CoinGecko key stays server-side.
- [x] The API shares the snapshot for 15 minutes and coalesces concurrent refreshes. Missing CoinGecko configuration does not break unrelated API routes.
- [x] The browser reads fresh balances for the selected testnet account without a private key. A missing account or failed balance read is an error, not an empty wallet. A switch during the review, including away and back, invalidates the result.
- [x] The TypeScript browser review uses the HBAR holding, SMA200, and 30-day return relative to BTC over matching dates to explain its result. Insufficient or invalid data cannot produce a SELL.
- [x] Chat shows the market data timestamp and labels prices as market references, not testnet quotes. It discloses what review information can go to the configured model provider; the review payload excludes the account ID, signing key, and raw history.
- [x] Automated tests exercise the public API route and headless chat flow without live credentials or a testnet transaction.

## Answer

Integrated in `5185092`: explicit chat review, read-only native HBAR evidence, and a shared 15-minute BTC/HBAR market snapshot. Verified with the API and headless chat suites.
