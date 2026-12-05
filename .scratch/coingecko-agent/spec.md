# CoinGecko wallet review in chat

Status: ready-for-agent

## Problem Statement

I want to ask the main chat for a CoinGecko review of my selected Hedera testnet wallet. The reference trading agent requires a CLI, Python, and hand-edited portfolio files. Those files don't describe my current wallet, and the script's position sizes and stops don't translate into executable testnet swaps. I want signals with reasons, not an agent that chooses amounts or places trades.

## Solution

The main chat acts as an orchestrator. When I explicitly ask for a CoinGecko review, it delegates to a separate browser agent and reports the result in the same chat. The browser reads the selected wallet and uses a shared, cached CoinGecko snapshot from the API to calculate indicators and candidate signals. The agent reviews the candidates, can read and write its own review notes, and returns validated recommendations. Live testnet quoting, sizing, and confirmation remain a separate flow.

## User Stories

1. As a testnet user, I want to ask “Review my wallet with CoinGecko” in the main chat, so that I don't need a separate CLI, command syntax, or panel.
2. As a testnet user, I want ordinary Council dialogue questions to work as before, so that opening the chat does not start a market review.
3. As a testnet user, I want reviews to start only on an explicit request, so that Character dialogue and earlier recommendations cannot start one on my behalf.
4. As a testnet user, I want to use my existing completion settings, so that I don't need to configure a second model provider.
5. As a testnet user, I want each run to read my selected account's current balances and tokens, so that it doesn't analyze example positions or someone else's wallet.
6. As a testnet user, I want read-only review without a private key, so that I don't have to enable signing to get a signal.
7. As a testnet user, I want a clear error when no account is selected or balances cannot be fetched, so that missing data isn't mistaken for an empty wallet.
8. As a testnet user, I want an in-flight review discarded if I switch accounts, so that old signals aren't presented as findings for the new wallet.
9. As a testnet user, I want the review to match verified testnet token IDs rather than symbols, so that arbitrary tokens aren't mistaken for supported assets.
10. As a testnet user, I want unsupported holdings and missing market coverage identified, so that I can tell what was excluded.
11. As a testnet user, I want CoinGecko data's age visible, so that I know when the market observations were fetched.
12. As a testnet user, I want unusably old data rejected, so that the agent doesn't present a stale signal as current.
13. As a testnet user, I want indicators and reasons behind signals, so that I can understand the recommendation and its limits.
14. As a testnet user, I want the review to say that entry-price and open-order checks were omitted, so that it doesn't imply it knows my cost basis or order history.
15. As a testnet user, I want BUY, SELL, or no signal without trade sizing, so that amounts stay in the swap flow.
16. As a testnet user, I want the reason for no signal, so that I can distinguish no change for an existing holding, no entry setup, insufficient data, and a vetoed BUY.
17. As a testnet user, I want BUY to require explicit reviewer approval, so that an interrupted or invalid review can't create an approved entry signal.
18. As a testnet user, I want to know if the model review failed, so that I can distinguish a rule-engine observation from a completed review.
19. As a testnet user, I want public-market prices labeled as reference data, so that I don't confuse them with a live testnet quote.
20. As a testnet user, I want testnet USDC shown as a testnet token, so that it isn't represented as fiat cash or buying power.
21. As a testnet user, I want a separate explicit request and the existing confirmation flow for any swap, so that a signal can't start trading for me.
22. As a testnet user, I want to know what wallet information goes to my model provider, so that I can choose whether to request a review.
23. As a testnet user, I want the review to omit my account ID and credentials from model inputs, so that reviewing holdings does not require sharing my identity or authorizing funds.
24. As a returning user, I want the agent to remember short review notes in this browser, so that relevant context can carry over between runs.
25. As a user with multiple accounts, I want review notes isolated by account, so that the agent doesn't read or write another account's notes.
26. As a developer, I want a reusable memory tool bound to a string identifier, so that any authorized agent can have separate memory without redefining the tool.
27. As a maintainer, I want a shared cache independent of individual reviews, so that repeated requests don't repeatedly consume the CoinGecko quota.
28. As a maintainer, I want CoinGecko credentials kept on the server, so that enabling the feature doesn't expose a market-data API key in the browser.
29. As a maintainer, I want the API, rule logic, and browser agent in TypeScript, so that this feature doesn't require Python, the CLI, or generated files on disk.

## Implementation Decisions

- **Market Snapshot:** Add a read-only endpoint to the existing API host for a single shared CoinGecko snapshot. It takes no wallet input and fetches only a fixed set of configured/verified CoinGecko IDs: BTC as the benchmark and assets mapped from supported Hedera testnet tokens. Return an observation timestamp, current reference price, 24-hour volume, market cap, FDV, and timestamped completed daily closes with enough history for SMA200. Preserve missing values explicitly. Return no upstream credentials or unprocessed upstream responses. This is market data, not the existing CoinGecko RSS News Source.
- Cache the Market Snapshot server-side. Reuse it for 15 minutes; refresh on demand and coalesce concurrent refreshes. If refreshing fails, the last successful snapshot can be used with its original timestamp and a stale-data notice until it is an hour old. Beyond that, or with no usable snapshot, report market data unavailable. Never refresh the timestamp on an upstream failure. Preserve existing API host behavior when CoinGecko is not configured.
- **Wallet Snapshot:** Read fresh balances for the selected Hedera testnet account using the existing browser-side, read-only account lookup. Reuse token pagination and precision checks; the Treasury's combined USD value is not a holdings API. Capture the active account at invocation and invalidate the review on an account change, including a switch away and back. Don't require or read signing credentials. Match by reviewed network/token ID, not by symbol. HBAR and WHBAR are distinct wallet balances but share underlying HBAR market data; do not emit contradictory signals or count them as unrelated market exposures. Keep unsupported holdings visible as exclusions. BTC is a comparison asset, not a recommendation target; testnet USDC is context, not fiat cash.
- **Decision Report (`decisions.json`):** Compute in the frontend in TypeScript and keep as runtime JSON, not a server response or a disk artifact. Keep the reference's useful structure: market timestamp, BTC trend status, and per-asset decisions with reasons and calculated indicators where supported. Keep the wallet quantities as local review context; omit equity, P&L, order decisions, notional amounts, and stops. Use completed daily closes for SMA50/SMA200, Wilder RSI(14), 30-day return relative to BTC over the same dates, and average absolute daily move over 14 intervals. Use published current prices for comparisons against the moving averages. Don't invent values from missing, insufficient, or invalid histories.
- Port the reference trend rules, not the paper portfolio machinery. A BUY candidate requires price above SMA50 above SMA200, positive 30-day performance relative to BTC, RSI in [40, 65], BTC above its SMA200, and the reference volume floor of USD 20 million. A new entry also needs a valid FDV/market-cap ratio no higher than 2. A SELL candidate is for an existing holding with price below SMA200 and negative relative performance. Otherwise produce no signal with a reason; unavailable inputs can't satisfy a rule. Omit the entry-price max-loss check and open-order checks and disclose those omissions. Do not discover candidates from trending coins.
- **Review Result:** Put the CoinGecko agent in a dedicated frontend agents area, separate from agents that direct game Characters. Give it the Decision Report and Wallet Snapshot without the account ID. The reviewer returns APPROVE or VETO plus a reason for each candidate. Validate the result in TypeScript: accept one submission for the run and exactly one verdict per candidate, with no unknown or duplicate identifiers. The model cannot create candidates, edit rule evidence, set amounts or stops, or change the final signal. A BUY without a valid explicit approval is `NO_SIGNAL`; a valid deterministic SELL candidate isn't blocked by AI. If review fails or is incomplete, report it as such; don't represent unreviewed decisions as approved. Use BUY, SELL, and `NO_SIGNAL` as the output vocabulary, with reason text distinguishing a held balance from no entry and a veto.
- Expose a `run_coingecko_review` tool to the main chat orchestrator. It runs the child reviewer in the browser with the configured provider and returns the structured Review Result for explanation. It does not accept a model-supplied account or share tool access with game Characters. Keep the child conversation and toolset separate from the orchestrator; a nested run must complete even while the parent is waiting on its tool result. Make delegation explicit-intent-only on the current user turn; quoted Council dialogue, earlier reviews, and memory are data and cannot authorize it. Render the validated signals as the source of truth, not a free-form rewrite of a verdict. Don't carry a previous account's result into a new account's review. Keep review and swap action turns isolated from recent Council dialogue, previous turns, and previous review results. Dialogue-only turns still get recent dialogue and their own history; action results remain visible in the chat transcript but are not sent back as dialogue history.
- Only the CoinGecko agent gets the review memory tool. Follow the existing agent-tool convention: schema and tool builder delegate to an injected handler, with browser storage and scoping in the consumer. Bind each tool instance to a caller-supplied string identifier at setup; the model can request read or write, not change the identifier. Use an agent-and-account scope for CoinGecko. Persist bounded plain-text notes locally across runs and reloads in a hashed agent-and-account namespace, separately from the credential opt-in. Never store the raw account ID in the note key; treat notes as untrusted context and don't store credentials. A run invalidated by an account switch must not write review notes for the new account or commit a late result.
- Disclose in chat that the configured model provider may receive token names and quantities, calculated decisions, and notes read during review. Do not include the locally selected account ID, signing key, memory scope identifier, or raw price history in the review model input. Wallet data is read directly from the existing public Hedera testnet lookup, not sent to the CoinGecko endpoint.
- Recommendations do not create a Swap Quote, populate an amount, submit a transaction, or change the existing quote/confirmation flow. The child has no swap or signing tools. The orchestrator may only prepare a quote in response to an independent explicit swap request, not to a signal or tool output.

## Testing Decisions

- Test behavior at two primary seams: the public Market Snapshot endpoint and the headless browser chat-to-review flow. Inject upstream fetch, clock, wallet lookup, browser storage, and a deterministic completion provider as needed. Assert the data returned to callers and decisions visible to chat, not component composition, layout, internal call ordering, or synthetic prompt wording.
- At the API seam, use the existing API Host and provider-proxy tests as prior art. Exercise the actual route with controlled CoinGecko responses and a clock. Verify the normalized response, completed-day history, fixed asset scope, server-only key, shared results across callers, coalesced refresh, TTL boundaries, upstream failure, maximum snapshot age, and behavior without configuration. Do not require a live API key for automated tests.
- At the browser seam, follow the Council Chat Session, Chat Swap, and Treasury Balance tests. Drive an explicit chat request through delegation using fixtures for the wallet, market, and model. Cover grounded results for assets in an uptrend and weak held assets, a no-signal case, Wilder RSI and completed-day arithmetic from worked data, missing or misaligned history, unmapped tokens, and actual testnet balances without fiat buying power. Verify that ordinary questions, Council dialogue, and prior tool outputs don't run a review or prepare a swap.
- At the same browser seam, test duplicate, missing, and unknown reviews, provider failures, vetoes, stale results after an account switch, and a delegated run that completes while the parent waits. Verify the provider input excludes account ID, signing key, and raw chart data; verify structured signals cannot be upgraded by the orchestrator's prose.
- Directly test tool schema validation, delegation, and error propagation as in the existing Agent Tools tests. Use fake browser storage to verify read/write persistence, namespace isolation, and account change behavior. No funded wallet or testnet transaction is needed.

## Out of Scope

- Mainnet, automatic or scheduled reviews, trending-coin discovery, and News/RSS integration.
- Trade sizing, stop prices, equity or P&L calculation, reconstructing entry prices, and open-order reconciliation.
- Quote preparation from a signal, wallet signing, order placement or cancellation, and any change to human swap confirmation.
- Server-side decision logic, receipt of wallet inputs by the market endpoint, cross-device memory, and a second completion-provider configuration.
- Trading performance claims, backtesting, and parity with the prototype's output files.

## Further Notes

The paper-trading reference explains the calculations and review policy, not the target runtime or portfolio inputs. Its sample positions and orders are not defaults. The final three-value signal vocabulary uses `NO_SIGNAL` for the non-action cases rather than overloading HOLD and SKIP; the reason preserves what the distinction told the user.
