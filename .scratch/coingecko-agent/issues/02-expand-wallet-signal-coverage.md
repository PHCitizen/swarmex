# 02: Expand the review to supported assets and entry signals

**What to build:** Extend the chat review beyond native HBAR. Give users an account-specific report for mapped assets that explains trend-based exit signals, possible entries, and why other holdings receive no signal.

**Blocked by:** 01: Review HBAR in chat

**Status:** resolved

- [x] The browser reads all wallet token pages and uses reviewed testnet token-ID mappings, not symbol matching. HBAR and WHBAR appear as distinct balances with shared market evidence, not conflicting signals or unrelated exposures.
- [x] The API adds only the verified mapped assets to the same shared snapshot. BTC is a benchmark, testnet USDC is context rather than fiat buying power, and unsupported holdings or missing coverage are called out.
- [x] The browser computes SMA50, SMA200, Wilder RSI(14), 30-day relative return versus BTC, and mean absolute daily move over 14 intervals from completed history. Missing, invalid, and misaligned data are handled explicitly.
- [x] A BUY candidate follows the spec's trend, RSI, benchmark, volume, and new-entry dilution filters. A SELL candidate still requires a holding and the weak-trend rule. Include reasons and indicators in the browser's structured Decision Report.
- [x] Chat distinguishes an unreviewed BUY candidate from a BUY signal; no BUY appears as approved. Explain that entry-price and open-order checks were omitted. Do not compute amounts or stops.
- [x] Direct behavior tests cover the expanded chat result using worked indicator examples, a qualifying entry, a weak holding, and unsupported or incomplete market data.

## Answer

Integrated in `c0d1a0a`: Read paginated holdings and match reviewed testnet IDs. Group HBAR and WHBAR for a single market decision, analyze SAUCE, and identify context-only USDC and unsupported holdings. Compute completed-day indicators and surface BUY candidates as unapproved. Full merged web and API suites passed.
