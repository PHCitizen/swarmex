# Account-backed Vault

The saved **Testnet account ID** in Settings supplies the Treasury balance. No private key is needed. The browser reads native HBAR from the Hedera testnet Mirror Node and follows every page of account token balances, not only the swap-supported assets.

SaucerSwap's testnet `/tokens` catalog supplies USD estimates by token ID and decimals; native HBAR uses reviewed WHBAR `0.0.15058`. Never match by symbol or assume a testnet stablecoin is worth $1. These are testnet estimates, not real-money value. Positive holdings absent from the catalog or without a usable positive price (including NFTs without pricing) are tracked as unpriced; the estimate includes only priced holdings.

Every $100 of the priced subtotal becomes one diamond; each remaining full $10 becomes one gold bar. $120 gives one diamond and two gold bars; less than $10 remains unrepresented. USD prices are rounded to eight decimal places, with fixed-point arithmetic for balances and denominations. The Vault renders up to six diamonds and all remaining gold bars. Hovering over the Vault shows only `Estimated Value: $5` (using the actual estimate, rounded to at most two decimal places without trailing zeros).

Saving a different account clears the previous result immediately. Superseded requests cannot overwrite the current account. Balances refresh every minute. Loading or failed requests show no inventory rather than invented or stale wealth, and the Vault tooltip shows the corresponding status. Clearing the private key does not change the public account balance. The account ID is restored after reload only if you [remember credentials](../browser-settings.md).

There is no persistent balance panel below the building. The tooltip appears beside the Vault only while the pointer is over it. The game's original canvas dimensions, centering, and viewport sizing remain unchanged.
