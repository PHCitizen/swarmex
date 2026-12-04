# Manual SaucerSwap in the Debugger

Status: ready-for-agent

## Problem Statement

I want to try a real Hedera testnet swap from the Swarmex Debugger without opening a separate prototype or starting a bot. I want to supply a private key once for the current page, see exactly what I'm authorizing, and know whether the swap confirmed or whether I need to check the network before trying again. As a developer, I want a small, reusable SaucerSwap interface that doesn't require callers to know Hedera transaction details and can accommodate mainnet later without exposing it now.

## Solution

Add a manual Swap section to the dev-only Debugger and a Swap Settings section for a dedicated testnet account. A live **Swap Quote** shows the proposed exchange and its slippage bounds without signing. Explicit confirmation starts one **Manual Swap**: one authorized attempt that can include prerequisite transactions. A **Signing Session** lets the user reuse credentials until they clear the key or leave the page. The private `@swarmex/saucerswap` workspace package owns quoting and execution; the web app owns credentials, interaction, and status presentation.

## User Stories

1. As a developer, I want Swap inside the existing Debugger, so that I don't need a standalone prototype route.
2. As a developer, I want to use Swap without running the demo or dispatching a synthetic event, so that game activity can't trigger signing.
3. As a testnet user, I want the network clearly identified as testnet, so that I know to use a dedicated testnet account and key.
4. As a testnet user, I want to choose from the supported assets, so that I don't have to find contract or token IDs.
5. As a testnet user, I want to get a live quote without credentials, so that I can inspect a swap before setting up signing.
6. As a testnet user, I want an exact-input quote, so that I can decide how much to spend and see the minimum I'll receive.
7. As a testnet user, I want an exact-output quote, so that I can decide how much to receive and see the maximum I'll spend.
8. As a testnet user, I want to see the route and quote expiration, so that I can tell what is being priced and whether the quote is still usable.
9. As a testnet user, I want clear feedback on invalid amounts, unsupported pairs, and expired quotes, so that I can correct the request before signing.
10. As a testnet user, I want edits to the swap terms to invalidate the old quote, so that I cannot sign a swap for different terms than the ones on screen.
11. As a testnet user, I want account changes to invalidate the old confirmation without forcing an unexpired quote to be fetched again, so that I can review which account will sign.
12. As a testnet user, I want to enter my account ID and private key in Swap Settings, so that credentials are separate from the swap form and provider settings.
13. As a testnet user, I want the account ID to be rememberable but the private key never to be persisted, so that a fresh page requires me to enter the key again.
14. As a testnet user, I want to reuse the key for multiple separately confirmed swaps on the same page, so that I don't have to paste it after every swap.
15. As a testnet user, I want to clear the key explicitly, so that no future swap can start until I provide it again.
16. As a testnet user, I want an attempt to keep the quote and credentials I confirmed even if I edit or clear Settings afterward, so that an in-flight swap doesn't change accounts or stop midway for that reason.
17. As a testnet user, I want confirmation to show the signing account and the quote's protected amount, so that I know what I'm authorizing.
18. As a testnet user, I want to learn before confirming that token association and router approval may be needed and may incur fees even if the swap fails, so that one confirmation doesn't hide additional transactions.
19. As a testnet user, I want router approval limited to what's needed for the quote, so that I don't grant unlimited allowance.
20. As a testnet user, I want repeated clicks to be unable to start concurrent signing attempts or resubmit the same quote, so that I don't inadvertently duplicate a swap.
21. As a testnet user, I want transaction IDs and HashScan links for the swap and any prerequisites, so that I can inspect what happened on testnet.
22. As a testnet user, I want a definitive failure distinguished from an unverified outcome, so that I don't mistake a missing receipt for proof that nothing happened.
23. As a testnet user, I want confirmed prerequisite transactions to remain visible if a later step fails or is unverified, so that I can account for changes and fees that already occurred.
24. As a testnet user, I want closing and reopening the Debugger to preserve the Signing Session and swap status, so that hiding the panel doesn't interrupt my work.
25. As a testnet user, I want no swap to resume automatically after refreshing or leaving the page, so that only my explicit confirmation starts an attempt.
26. As a package consumer, I want one client constructed for an explicit network, so that every quote and transaction uses the same deployment.
27. As a package consumer, I want asset metadata and high-level quote and execution operations, so that I don't duplicate token metadata or manage SDK transactions and approvals myself.
28. As a maintainer, I want deployment-specific configuration kept inside the package, so that adding a separately reviewed mainnet deployment later doesn't require redesigning the Debugger or scattering network switches across it.

## Implementation Decisions

- Retain `@swarmex/saucerswap` as a private workspace package. Build on the branch's V2 quote and execution logic; remove the standalone prototype route, demo quote flow, bot workflow, trading-plan export, and bot-specific documentation and tests from the delivered feature. Preserve current game and event debugging behavior.
- The package exposes `createSaucerSwap` with an explicit network choice. Testnet is the only supported choice. A **Deployment** ties the network to its endpoints, chain identity, contract IDs, supported assets and pools, SDK client selection, and explorer links. Don't expose raw router or endpoint overrides or a mainnet selector. Retain reviewed, verified routes; don't imply arbitrary asset or route support.
- The client exposes supported asset metadata, `quoteSwap`, and `executeQuotedSwap`. Use decimal-string amounts, exact-input and exact-output modes, slippage limits, and deadlines. Quotes are read-only and require no signer. Execution takes the original, unexpired, single-use quote issued by that client. Don't reconstruct it from display data, silently reprice it, extend its deadline, or expose SDK objects to the Debugger.
- Put the account ID and masked private key in Swap Settings, separate from completion settings. Keep the private key page-local and use it only for local signing; never write it to storage, expose it in URLs, logs, errors, or events, or send it to a backend or network endpoint. Non-secret account ID persistence is allowed. Do not keep credentials on the package client.
- Put Swap inside the dev-only Debugger, independent of Run Demo and its event feed. Changing quote terms invalidates the quote and confirmation, including any in-flight response for the old terms. An account change invalidates confirmation, not a still-valid quote. Confirm shows the testnet account, minimum receive or maximum spend as applicable, and possible prerequisite transactions and fees; displayed swap bounds exclude transaction fees.
- Confirm starts at most one active Manual Swap and captures the quote and credentials for that attempt. Editing Settings or choosing **Clear key** affects future attempts only. Closing the Debugger is neither cancellation nor a session reset. On refresh or page exit, the app clears its Signing Session, makes a best-effort stop of steps not yet submitted, and never resumes the attempt. Already submitted transactions may settle.
- Execution handles token association, bounded allowance, signing, submission, and receipts. Expose transaction IDs and HashScan links as they become available, including when a receipt can't be verified. The Debugger distinguishes confirmed success, a definitive failure, and **Outcome unknown** for an ambiguous submission. Preserve already reported prerequisite outcomes. Never automatically retry a swap after an ambiguous outcome.

## Testing Decisions

- Test at two behavioral seams: the package's public client interface and the web app's Manual Swap and Signing Session logic. Assert results and decisions visible to callers and the Debugger, not React tree structure, toggle behavior, or layout. Reuse the branch's public package and mocked execution tests and the repo's direct completion-settings tests with in-memory storage as prior art.
- At the package seam, cover live quote mapping using deterministic responses and worked decimal examples for both modes; no signing to quote; rejection of expired, copied, consumed, and different-client quotes; transaction ordering and bounded allowance; and receipt handling that preserves transaction identity and never retries an ambiguous swap.
- At the web seam, cover key reuse, clear and fresh-page behavior, and storage that never contains the key. Use a fake swap client to cover changed terms and late responses, changed account with a reusable quote, duplicate confirmation, credential snapshot semantics, and distinct confirmed, failed, and unknown outcomes with the correct transaction links.
- No funded account or live submission is required by automated tests. Use a dedicated funded testnet account for any manual signed smoke test; report it separately from automated verification.

## Out of Scope

- Mainnet support, a network switcher, arbitrary deployments, and public package publishing.
- Bots, scheduled or conditional execution, paper automation, background jobs, and automatic retry or resume.
- External wallet integration, server-side signing, persistent private keys, or cancellation/revocation of submitted transactions or allowances.
- Arbitrary-token discovery, best-route optimization, staking, and liquidity management.

## Further Notes

The `saucer-swap` branch is the implementation reference, not the target behavior. Its prototype and testnet bot notes describe earlier goals that this spec supersedes for the Debugger POC. The branch reports read-only live quote validation but not an end-to-end signed browser swap.
