# SaucerSwap in the Debugger

In the development build, open **Debugger** and find **Swap · Hedera testnet**. Enter an amount of HBAR, choose SAUCE or USDC, and select **Get live quote**. You can change the slippage tolerance in basis points; the default is 50 basis points (0.5%).

A **Swap Quote** shows the expected output, minimum receive after slippage, route, and expiry. Editing the terms clears the quote. If it expires, request a fresh quote. The current flow is read-only and independent of **Run Demo**. It needs no account or key and does not submit a transaction.

The private `@swarmex/saucerswap` workspace package gets quotes from the Hedera testnet Mirror Node after verifying the pool against the SaucerSwap V2 factory. It exposes an explicit testnet client and supported asset metadata; the Debugger does not configure deployment endpoints or contract IDs.
