# SaucerSwap on Hedera testnet

Research checked **2026-12-04** against official documentation, SaucerSwap Labs source, the first-party test API, and Hedera's public testnet Mirror Node. No transactions were signed or submitted.

## Conclusion and implementation recommendation

**Testnet is documented, reachable, and returned working V1 and V2 simulated quotes during this investigation.** SaucerSwap explicitly publishes testnet REST and contract environments and recommends V2 for new AMM integrations; V1 is live but legacy. This establishes integration availability, not a service-level guarantee or proof that a funded swap will settle. [Developer overview][overview] [Live probes](#live-verification)

**Recommended smallest maintained implementation:** a V2-only, exact-input adapter, initially restricted to the verified WHBAR/SAUCE and USDC/WHBAR pools below. Discover pool fee/metadata from the test REST API, quote the exact route through QuoterV2 using a free Mirror Node simulation, then ABI-encode the router call for the existing Hedera wallet transaction mechanism. Treat association, allowance, slippage and deadline as explicit preconditions. Avoid implementing a route optimizer, position management, V3 order-book integration, or a new SDK dependency for the first slice. This is a recommendation based on the officially recommended V2 surface and its documented quote/execution examples, not an official SaucerSwap architectural requirement. [overview] [V2 quotes][v2quote] [V2 tokens][v2tokens]

For an intentionally throwaway demonstration, V1 is mechanically simpler: its router performs both quoting and execution, paths are address arrays, and HBAR has dedicated methods with automatic exact-output refunds. The tradeoff is choosing the officially designated legacy integration. [overview] [V1 quotes][v1quote] [V1 HBAR input][v1in]

## Verified testnet deployment IDs

The contract rows are from the canonical deployment table and were independently checked with `GET https://testnet.mirrornode.hedera.com/api/v1/contracts/{id}`: each returned HTTP 200, `deleted:false`, nonempty runtime bytecode and the EVM address shown. Tokens were checked with `/tokens/{id}`. **Do not substitute mainnet IDs.** [deployments] [Mirror Node contract API example][mirror-router]

| Role | Hedera testnet ID | Verified EVM address |
| --- | --- | --- |
| V1 factory | `0.0.9959` | `0x00000000000000000000000000000000000026e7` |
| V1 current RouterV3 | `0.0.19264` | `0x0000000000000000000000000000000000004b40` |
| V2 factory | `0.0.1197038` | `0x00000000000000000000000000000000001243ee` |
| V2 SwapRouter | `0.0.1414040` | `0x0000000000000000000000000000000000159398` |
| V2 QuoterV2 | `0.0.1390002` | `0x00000000000000000000000000000000001535b2` |
| V2 NonfungiblePositionManager | `0.0.1308184` | `0x000000000000000000000000000000000013f618` |
| WHBAR **contract** | `0.0.15057` | `0x0000000000000000000000000000000000003ad1` |
| WhbarHelper | `0.0.5286055` | `0x000000000000000000000000000000000050a8a7` |

All rows: [canonical deployments][deployments]; live verification URLs use the exact `/contracts/{id}` template above.

| Token | Testnet ID | Decimals | Evidence / distinction |
| --- | --- | --- | --- |
| WHBAR **HTS token** | `0.0.15058` | 8 | Use this token, **not the WHBAR contract**, in swap paths. [deployments] [mirror-whbar] |
| SAUCE | `0.0.1183558` | 6 | Canonical SaucerSwap test token. [deployments] [mirror-sauce] |
| USDC used by SaucerSwap's listed test pools | `0.0.5449` | 6 | Official test API identifies USD Coin / USDC with `dueDiligenceComplete:true`; appears in V1 and V2 pools. This is **not a claim of Circle issuance or dollar backing**. [tokens] [v1pools] [v2pools] [mirror-usdc] |
| Another USDC token, not interchangeable | `0.0.429274` | 6 | Exists on Hedera testnet and appears in the SaucerSwap token list, but is not the listed USDC above (`dueDiligenceComplete:false`); no pair among the selected WHBAR/SAUCE/USDC pools returned for it. Do not silently substitute it. [tokens] [mirror-other-usdc] [v2pools] |

The V2 LP NFT collection is `0.0.1310436` according to the canonical deployment table; it was not independently probed here. The table marks V1 router `0.0.2230930` and WHBAR contract/token `0.0.2230358` / `0.0.2230359` deprecated. [deployments]

**Token identity must be allowlisted by network + ID, not symbol or name.** The first-party test token list contains many duplicate USDC symbols and even instruction-like token names; these are untrusted metadata, not deployment guidance. [tokens]

## Live verification

Observed responses on 2026-12-04:

| Request | Observed result |
| --- | --- |
| `GET https://test-api.saucerswap.finance/tokens` | HTTP 200; included the verified IDs/decimals above. [tokens] |
| `GET https://test-api.saucerswap.finance/pools` | HTTP 200; 869 V1 pool entries. Selected WHBAR/SAUCE pool `0.0.2656382`, USDC/WHBAR `0.0.2661044`, USDC/SAUCE `0.0.3178230`, all with positive reported reserves. [v1pools] |
| `GET https://test-api.saucerswap.finance/v2/pools` | HTTP 200; 32 V2 pool entries. WHBAR/SAUCE pool `0.0.2661057`, fee `3000`, liquidity `1223893875026`; USDC/WHBAR pool `0.0.9283328`, fee `3000`, liquidity `120043203390`. These are a snapshot, not guaranteed future liquidity. [v2pools] |
| Mirror simulation: V1 router `getAmountsOut(100000000,[WHBAR,SAUCE])` | HTTP 200; decoded amounts `[100000000,56683537]`: 1 HBAR quoted to **56.683537 SAUCE**. [call-api] [v1quote] |
| Mirror simulation: V2 QuoterV2 `quoteExactInput(WHBAR + 000bb8 + SAUCE,100000000)` | HTTP 200; decoded `amountOut=48220701`: 1 HBAR quoted to **48.220701 SAUCE**. [call-api] [v2quote] |

Simulation endpoint: `POST https://testnet.mirrornode.hedera.com/api/v1/contracts/call`, JSON body `{block:"latest",to:<verified contract EVM address>,data:<ABI-encoded call>}`. The V2 probe used selector `0xcdca1753`, a 43-byte packed path, and the token long-zero addresses for IDs `15058` and `1183558`. These successful quotes verify more than merely finding old deployment records, but **no exact-output simulation, signed swap, faucet, token acquisition, or wallet flow was tested**. [call-api] [v2quote]

Implementation verification additionally established that pool `0.0.2661057` has
CREATE2 EVM alias `0x37814edc1ae88cf27c0c346648721fb04e7e0ae7`, matching the V2
factory's `getPool(WHBAR,SAUCE,3000)` result. It is **not** the numeric-ID long-zero
address. Resolve pool identity using the Mirror Node `evm_address` before comparing
it with factory results. [Pool record](https://testnet.mirrornode.hedera.com/api/v1/contracts/0.0.2661057)

The requested [production Explore page][app] responded with its current app shell, but its market data remained client-side loading in the fetched document. This research did **not** establish a working testnet web-app URL or a network switch in that production page; use the documented test API and testnet contracts rather than inferring network from this URL. [app] [overview]

## ABI and source-of-truth locations

Use SaucerSwap's Hedera-modified interfaces rather than assuming a generic Uniswap deployment has identical native handling. Official source locations verified:

| Component | Official source |
| --- | --- |
| V1 router, quoting, native methods | [saucerswap-periphery / contracts/UniswapV2Router02.sol][v1source] and its `contracts/interfaces/IUniswapV2Router01.sol` / `IUniswapV2Router02.sol` |
| V1 factory/pair | [saucerswaplabs-core][v1core] |
| V2 router tuple shapes | [contracts/interfaces/ISwapRouter.sol][router-interface] and [SwapRouter.sol][router-source] |
| V2 quoter | [contracts/lens/QuoterV2.sol][quoter-source]; ABI interface at `contracts/interfaces/IQuoterV2.sol` in the same repository |
| V2 native payment/refund helpers | [contracts/base/PeripheryPayments.sol][payments] |
| V2 position manager | [contracts/NonfungiblePositionManager.sol][positions-source]; interface at `contracts/interfaces/INonfungiblePositionManager.sol` |
| V2 factory/pool | [saucerswaplabs-v2-core][v2core] |

The official V2 periphery `package.json` identifies `@saucerswaplabs/saucerswap-v2-periphery` as a **smart-contract package**, version `1.4.2-solc-0.8`, not a complete routing/wallet SDK. Its artifact file glob is unusual (`artifacts/contracts/se**/*.json`), so do not assume a published package contains every desired ABI; pin reviewed interface-derived ABI fragments or verify the actual artifact contents. Registry availability/package contents were not tested. [package]

## Exact-in / exact-out calls

All amounts below are integer smallest units, deadlines are Unix seconds, and native HBAR in a path is represented by the **WHBAR token**. [v1quote] [v2quote] [v2tokens]

### V1: quote and execute on RouterV3

| Direction | Exact input | Exact output |
| --- | --- | --- |
| Quote | `getAmountsOut(uint256 amountIn,address[] path) → uint256[] amounts`; output is final element | `getAmountsIn(uint256 amountOut,address[] path) → uint256[] amounts`; input is first element |
| Token → token | `swapExactTokensForTokens(amountIn,amountOutMin,path,to,deadline)` | `swapTokensForExactTokens(amountOut,amountInMax,path,to,deadline)` |
| HBAR → token | `swapExactETHForTokens(amountOutMin,path,to,deadline)` payable | `swapETHForExactTokens(amountOut,path,to,deadline)` payable |
| Token → HBAR | `swapExactTokensForETH(amountIn,amountOutMin,path,to,deadline)` | `swapTokensForExactETH(amountOut,amountInMax,path,to,deadline)` |

Sources: [V1 quotes][v1quote], [tokens][v1tokens], [HBAR input][v1in], [HBAR output][v1out]. V1 paths are **forward input-to-output for both quote types**, unlike V2 exact-output paths. Native input starts with WHBAR; native output ends with WHBAR. `ETH` in function names means HBAR on these deployments. Exact-output HBAR input automatically refunds `msg.value - actualInput` to the caller; token-to-HBAR functions unwrap internally. [v1quote] [v1in] [v1out]

V1 also documents `SupportingFeeOnTransferTokens` exact-input variants for custom-fee tokens. Do not generalize an ordinary quote into a guarantee for arbitrary custom-fee assets; initially restrict supported tokens. [v1in] [v1out] [v1tokens]

### V2: quote on QuoterV2, execute on SwapRouter

- `quoteExactInput(bytes path,uint256 amountIn)` returns `(uint256 amountOut,uint160[] sqrtPriceX96AfterList,uint32[] initializedTicksCrossedList,uint256 gasEstimate)`. [v2quote]
- `quoteExactOutput(bytes path,uint256 amountOut)` returns `(uint256 amountIn,uint160[] sqrtPriceX96AfterList,uint32[] initializedTicksCrossedList,uint256 gasEstimate)`. [v2quote]
- Packed path is `20-byte token | 3-byte uint24 fee | 20-byte token | ...`; `3000` / `000bb8` means 0.30%. Exact input is forward; **exact output reverses the entire route including the hop fee order**. Read fees from actual pools, not a guessed default. [v2quote] [v2pools]
- `exactInput((bytes path,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum)) payable → uint256 amountOut`. [router-interface]
- `exactOutput((bytes path,address recipient,uint256 deadline,uint256 amountOut,uint256 amountInMaximum)) payable → uint256 amountIn`. [router-interface]
- Single-pool `exactInputSingle` / `exactOutputSingle` also exist; their structs include `tokenIn,tokenOut,fee,recipient,deadline`, the corresponding amount/bound fields and `sqrtPriceLimitX96`. The path APIs avoid maintaining a second encoding shape. [router-interface]
- Quoter functions are **not Solidity `view`**: they simulate swaps and catch intentional callback reverts. Use `eth_call`, ethers `staticCall`/`provider.call`, or Mirror `/contracts/call`; do not submit a paid quote transaction. [quoter-source] [v2quote]

### V2 native HBAR flow

| Flow | Required execution shape |
| --- | --- |
| HBAR → token, exact in | `multicall([exactInput(params),refundETH()])`, payable input amount; route starts WHBAR; final recipient is user. Refund is recommended even for exact input. |
| HBAR → token, exact out | `multicall([exactOutput(params),refundETH()])`, payable maximum input; reversed route ends WHBAR. Refund excess **in the same transaction**. |
| Token → HBAR, exact in/out | Route ends WHBAR in forward notation (starts WHBAR for reversed exact output). Set swap recipient to **SwapRouter**, then atomically `multicall([swap(params),unwrapWHBAR(amountMinimum,userRecipient)])`. No native input value. |
| Token → token | Ordinary `exactInput` / `exactOutput`, user recipient; no wrap/unwrap required. |

Sources: [V2 HBAR input][v2in], [V2 HBAR output][v2out], [V2 token swaps][v2tokens], [payment implementation][payments]. `refundETH()` sends the router's remaining native balance to **msg.sender**; `unwrapWHBAR` unwraps its entire WHBAR balance after enforcing the minimum. Do not leave recoverable funds on the router between transactions. Docs show `unwrapWHBAR(0,recipient)` after a bounded swap; using an appropriate nonzero bound is an implementation choice. [payments] [v2out]

**Do not directly wrap/unwrap through WHBAR or approve WHBAR as spender.** SaucerSwap publishes an allowance security advisory; use router-native flows for swaps and **WhbarHelper** for standalone wrapping/unwrapping. Contract ID and token ID are different entities. [whbar] [deployments]

## HTS, allowance and amount pitfalls

- Associate the receiving account with the output HTS token **before** swapping; SaucerSwap warns otherwise of `TOKEN_NOT_ASSOCIATED_TO_ACCOUNT`. Explicit association is the documented safe precondition; do not assume every wallet has automatic association capacity. Native HBAR output is not an HTS receipt. [v1in] [v2tokens] [v2out]
- Non-native input requires allowance to the **executing router**, in the token's smallest units; neither factory nor quoter is the spender. Docs demonstrate SDK allowance/association transaction classes. Exact-output allowance must cover the allowed maximum, not merely the original quoted input. [v1out] [v2tokens]
- Hedera-modified V2 `TransferHelper` uses HTS precompile `0x167`, checks success response `22`, and converts transfers/approvals through `SafeCast.toInt64`. Do not blindly apply generic ERC-20 `uint256.max` allowance/amount assumptions; bounded approvals are the simplest policy. [transfer-helper]
- The router and quoter expose **owner-only** association helpers. Arbitrary custom-token routes can fail even if the user associated successfully; token acceptance by these deployed contracts is not something an ordinary user can repair with a call to those helpers. This supports an initial allowlist over unrestricted token routing. [router-source] [quoter-source]
- WHBAR amounts/quotes use **8 decimals**; SAUCE and selected USDC use **6**. Use integers, not floating-point arithmetic. Snapshot token records had no fixed/fractional custom fees. [mirror-whbar] [mirror-sauce] [mirror-usdc]
- **Critical unit split:** relay JSON-RPC transaction `value` is **18-decimal weibars**, whereas EVM `msg.value` and contract balances are **8-decimal tinybars**. ABI quote/swap amount fields for WHBAR remain 8-decimal token units. With Hedera SDK `.setPayableAmount`, pass an explicitly constructed HBAR amount; do not copy a tinybar bigint into ethers `value` unchanged. [Hedera relay docs][relay] [v2in]
- SaucerSwap examples use `@hashgraph/sdk` plus ethers ABI encoding (`Interface.encodeFunctionData`, then SDK `ContractExecuteTransaction.setFunctionParameters`). Current Hedera docs identify `@hiero-ledger/sdk` as the new JS package name; use the project's installed compatible SDK rather than mechanically copying old imports. [v2tokens] [relay]

## API / SDK support and remaining caveats

- Public REST testnet base is **`https://test-api.saucerswap.finance`**, not an inferred `testnet-api` hostname. `/tokens`, `/pools`, `/v2/pools` were live; official docs say the REST data API requires no authentication. [overview] [tokens] [v1pools] [v2pools]
- Documented V1/V2 swap quotes are read-only contract simulations; the REST pool API is for discovery and data. The V2 "JavaScript SDK" examples use the Hedera SDK for submission and ethers for ABI encoding, as `@swarmex/saucerswap` already does. No standalone supported SaucerSwap TypeScript AMM routing SDK was verified; the official periphery package is Solidity-oriented. [overview] [v2quote] [v2in] [package]
- SaucerSwap Labs publishes a separate Hedera Agent Kit plugin with testnet V2 quotes, swaps, and automatic pool discovery. Its documented swap accepts an input amount, routes only through a single pool, and sets `amountOutMinimum: 0`. It is not a replacement for the browser's one-off confirmation flow, which submits the original quote with its slippage bound and supports exact output. [agent-plugin]
- The documented **V3 Orderbook API** has a separate testnet base `https://testnet-orderbook-api.saucerswap.finance`. Do not confuse its exact-input/output market quote endpoints with V1/V2 AMM routing. V3 was outside this execution probe. [overview] [deployments]
- Testnet chain ID is **296**; public Hashio is `https://testnet.hashio.io/api`. Hedera labels Hashio development/testing-only; production needs an appropriate relay/provider. SaucerSwap likewise warns public Mirror Nodes have shared rate limits. [relay] [v2quote]
- Published testnet deployments plus working simulations establish current usefulness, **not funded trade execution, token faucet availability, stable liquidity, dollar-pegged test USDC, or uninterrupted support**. Only test HBAR funding through the Hedera developer portal is documented in the reviewed overview. Revalidate token IDs, pools and simulation immediately before enabling the adapter; a real funded smoke swap is still required. [overview] [Live verification](#live-verification)

[overview]: https://docs.saucerswap.finance/developers/overview.md
[deployments]: https://docs.saucerswap.finance/developers/contracts.md
[v1quote]: https://docs.saucerswap.finance/developers/v1/swap/swap-quote.md
[v1in]: https://docs.saucerswap.finance/developers/v1/swap/swap-hbar-for-tokens.md
[v1out]: https://docs.saucerswap.finance/developers/v1/swap/swap-tokens-for-hbar.md
[v1tokens]: https://docs.saucerswap.finance/developers/v1/swap/swap-tokens-for-tokens.md
[v2quote]: https://docs.saucerswap.finance/developers/v2/swap/swap-quote.md
[v2in]: https://docs.saucerswap.finance/developers/v2/swap/swap-hbar-for-tokens.md
[v2out]: https://docs.saucerswap.finance/developers/v2/swap/swap-tokens-for-hbar.md
[v2tokens]: https://docs.saucerswap.finance/developers/v2/swap/swap-tokens-for-tokens.md
[whbar]: https://docs.saucerswap.finance/developers/whbar/overview.md
[tokens]: https://test-api.saucerswap.finance/tokens
[v1pools]: https://test-api.saucerswap.finance/pools
[v2pools]: https://test-api.saucerswap.finance/v2/pools
[app]: https://www.saucerswap.finance/explore?preset=active
[mirror-router]: https://testnet.mirrornode.hedera.com/api/v1/contracts/0.0.1414040
[mirror-whbar]: https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.15058
[mirror-sauce]: https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.1183558
[mirror-usdc]: https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.5449
[mirror-other-usdc]: https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.429274
[call-api]: https://testnet.mirrornode.hedera.com/api/v1/contracts/call
[v1source]: https://github.com/saucerswaplabs/saucerswap-periphery/blob/master/contracts/UniswapV2Router02.sol
[v1core]: https://github.com/saucerswaplabs/saucerswaplabs-core
[v2core]: https://github.com/saucerswaplabs/saucerswaplabs-v2-core
[router-interface]: https://github.com/saucerswaplabs/saucerswaplabs-v2-periphery/blob/master/contracts/interfaces/ISwapRouter.sol
[router-source]: https://github.com/saucerswaplabs/saucerswaplabs-v2-periphery/blob/master/contracts/SwapRouter.sol
[quoter-source]: https://github.com/saucerswaplabs/saucerswaplabs-v2-periphery/blob/master/contracts/lens/QuoterV2.sol
[payments]: https://github.com/saucerswaplabs/saucerswaplabs-v2-periphery/blob/master/contracts/base/PeripheryPayments.sol
[positions-source]: https://github.com/saucerswaplabs/saucerswaplabs-v2-periphery/blob/master/contracts/NonfungiblePositionManager.sol
[transfer-helper]: https://github.com/saucerswaplabs/saucerswaplabs-v2-periphery/blob/master/contracts/libraries/TransferHelper.sol
[package]: https://github.com/saucerswaplabs/saucerswaplabs-v2-periphery/blob/master/package.json
[agent-plugin]: https://github.com/saucerswaplabs/hedera-agent-kit-saucer-swap-plugin#known-limitations
[relay]: https://docs.hedera.com/hedera/core-concepts/smart-contracts/json-rpc-relay
