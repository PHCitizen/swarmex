# SaucerSwap in the Debugger

In the development build, open **Debugger** and find **Swap · Hedera testnet**. Enter an amount of HBAR, choose SAUCE or USDC, and select **Get live quote**. You can change the slippage tolerance in basis points; the default is 50 basis points (0.5%).

A **Swap Quote** shows the expected output, minimum receive after slippage, route, and expiry. Editing the terms clears the quote. If it expires, request a fresh quote. Quoting needs no account or key. Neither quotes nor manual swaps depend on **Run Demo**.

## Confirm a testnet swap

1. In **Swap Settings**, enter a dedicated Hedera testnet account ID and its single-key ED25519 or ECDSA private key (raw hex or DER hex).
2. With a fresh quote, select **Review testnet swap**. Check the signing account, HBAR spend, minimum receive, and potential fees. A receiving-token association may be required before the swap. Fees are separate from the quoted bounds.
3. Select **Confirm testnet swap** to authorize one attempt. Each reported transaction has a testnet HashScan link. If you see **Outcome unknown**, check the link before attempting another swap. An unverified receipt does not mean the transaction failed.

The masked key is kept in page memory. Closing the Debugger preserves the Signing Session and swap status. **Clear key** prevents new attempts but does not interrupt a confirmed one. Leaving or refreshing the page clears the key and stops steps that have not yet been submitted where possible. Already submitted transactions can still settle; nothing resumes automatically.

The private `@swarmex/saucerswap` workspace package gets quotes from the Hedera testnet Mirror Node after verifying the pool against the SaucerSwap V2 factory. It exposes an explicit testnet client and supported asset metadata; the Debugger does not configure deployment endpoints or contract IDs.
