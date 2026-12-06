# 04: Turn the surviving signal into an informational quote

**What to build:** Give Tess a visible Portfolio Manager role. She turns the surviving signal into a single informational market quote or explains why there is no trade.

**Blocked by:** 02: Narrow up to three signals to one

**Status:** ready-for-agent

- [ ] Only Tess reads holdings and balances for the selected Hedera testnet wallet. Use HBAR, WHBAR, SAUCE, and testnet USDC only.
- [ ] Tess chooses the counterpart token without changing the signal: BUY places the signal asset on the output side; SELL places it on the input side.
- [ ] Before quoting, validate actual token identity and precision and require a positive input amount strictly below the selected wallet’s balance of that token. There is no user-set cap.
- [ ] Use a quote-only adapter, initially with one candidate. Accept only a live quote that matches its requested pair and amount. Tess states action, pair, input amount, rationale, and quote expiry, or speaks NO_TRADE if she declines, market data is unusable, balances cannot be read, or no usable quote exists.
- [ ] Ignore pending results on a wallet switch, including switching away and back, or after Tess’s stage times out. Disclose the wallet data this automatic role may send to the model, without sending account identifiers or credentials.
- [ ] Headless tests cover buy/sell orientation, the strict balance check, quote validity, wallet changes and late results. Nothing is prefilled, reviewed for authorization, confirmed, signed, submitted, or executed.

Spec: [Trade Council](../spec.md).
