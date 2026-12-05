# SaucerSwap in the Debugger

In the development build, open **Debugger** and find **Swap · Hedera testnet**. Choose a spend and receive asset, then select **Exact input** to set what you spend or **Exact output** to set what you receive. Enter the amount and select **Get live quote**. The slippage tolerance defaults to 50 basis points (0.5%).

The supported assets are HBAR, WHBAR, SAUCE, and the reviewed testnet USDC. SAUCE ↔ USDC routes through WHBAR. HBAR ↔ WHBAR wrapping by itself is not a swap.

A **Swap Quote** shows the expected amounts, route, expiry, and slippage bound: **Minimum receive** for exact input or **Maximum spend** for exact output. Changing the mode or any other terms clears the quote. If it expires, request a fresh quote. Quoting needs no account or key. Neither quotes nor manual swaps depend on **Run Demo**.

## Confirm a testnet swap

1. Select **Open settings**. Under **Swap Settings**, enter a dedicated Hedera testnet account ID and its single-key ED25519 or ECDSA private key (raw hex or DER hex), then select **Save**. Completion Settings above it configures the AI provider separately.
2. With a fresh quote, select **Review testnet swap**. Check the signing account, swap amounts, and potential fees. Receiving a token may require association, and spending a token requires a router allowance capped at the exact input or maximum spend. Fees are separate from the swap amounts. Unused allowance can remain if the swap spends less than the cap or doesn't complete.
3. Select **Confirm testnet swap** to authorize one attempt, including these prerequisites. Each reported transaction has a testnet HashScan link. Confirmed prerequisites remain visible even if the swap fails. If you see **Outcome unknown**, check the link before attempting another swap. An unverified receipt does not mean the transaction failed.

The private key is kept in page memory. After saving and when you reopen Settings, the password field contains the saved key but masks it on screen. To remove the key, empty the field and select **Save**. This prevents new attempts but does not interrupt a confirmed one. Closing Settings without saving or closing the Debugger preserves the Signing Session and swap status. Leaving or refreshing the page clears the key and stops steps that have not yet been submitted where possible. Already submitted transactions can still settle; nothing resumes automatically.

The private `@swarmex/saucerswap` workspace package gets quotes from the Hedera testnet Mirror Node after verifying the pool against the SaucerSwap V2 factory. It exposes an explicit testnet client and supported asset metadata; the Debugger does not configure deployment endpoints or contract IDs.
