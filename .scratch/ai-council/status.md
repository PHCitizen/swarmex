# AI Council — functional status

Checked: 2026-12-06.

## Verdict

The internal paper-trading workflow passes its automated browser and core tests.
The complete live-money system is NOT DONE. No funded account was used.

PASS means verified within the stated test scope, not proven trading performance.
PARTIAL means implemented with a stated limitation. NOT VERIFIED means no actual
connection was exercised. SKIPPED means intentionally excluded by the request.

## Requirement checklist

| Requirement | Status | Scope / evidence |
| --- | --- | --- |
| AI proposes; plain code authorizes and sizes orders | PASS | Risk gate, broker and approval tests |
| Broker/signing keys unavailable to council agents | PASS | Council roles are tool-free; paper broker has no signing/network capability |
| Hours-to-days trading horizon | PASS | One-hour to seven-day holding durations enforced |
| Shared untrusted-news instructions and JSON validation | PASS | Role prompts and strict schema tests |
| News feeds, delivery, Mailbox and Mira handoff | PASS | Browser SSE flow and delivery regression |
| Actual configured BBC News RSS feed | PASS | Read-only HTTP 200, parsed 28 entries; publication/link metadata available |
| Actual configured CoinDesk RSS feed | PASS | Read-only HTTP 200, parsed 25 entries; publication/link metadata available |
| Mira wakes with configured completion and keeps reading during a trading halt | PASS | News Reader and market-halt regression tests |
| Scout structured filtering contract | PASS | Controlled completion through actual browser runtime |
| Analyst, Skeptic and Portfolio Manager sequence | PASS | Controlled completion through actual browser runtime |
| Separate role model selection | PASS | Configuration and completion-event tests |
| Scout actually uses a cheap model; Analyst actually uses strongest available model | PARTIAL | Operator must select appropriate model IDs; blank IDs share the default |
| Actual user-selected AI provider connection and live reasoning quality | NOT VERIFIED | Browser test deliberately uses controlled responses, not actual credentials or billed calls |
| Verifier agent | SKIPPED | As requested; human source confirmation is required instead |
| UNCONFIRMED/FALSE news and Skeptic BLOCK cannot trade | PASS | Deterministic policy rejection tests |
| 0.5% modeled risk budget and code-computed quantity | PASS | Includes configured execution-cost allowances; gaps can exceed the budget |
| 2% daily-loss halt | PASS | Latched halt and UTC-day rollover tests |
| 10% ticker and 50% gross exposure caps | PASS | Positions and pending exposure included |
| Watchlist-only tickers and limit-only orders | PASS | Risk and executor validation |
| Stale data, wide spread and duplicate rejection | PASS | Policy tests and persistent signal/order IDs |
| Manual kill switch, API-error and position-mismatch halt | PASS | New orders blocked; protective exits remain quote-driven |
| Code-owned paper executor and virtual portfolio | PASS | Full browser approval → fill → target exit |
| Stop-loss, take-profit and maximum-hold exits | PASS | Long/short gap, timeout and duplicate-close regressions |
| Human order approval | PASS | No council order exists before explicit approval |
| Logs for inputs, prompts, outputs, approvals, orders and fills | PASS | Public journal export validated in browser |
| Persist balance and positions across reload | PASS | Browser reload preserves the paper account and does not replay model calls |
| Buy-and-hold and Analyst-only comparisons | PARTIAL | Reports work; Analyst-only reuses the council Analyst on Scout-selected news, not an independent model run |
| Fees, slippage and model costs | PARTIAL | Configurable simulation assumptions and per-call estimates, not actual provider billing; no borrow/funding costs |
| Realistic venue execution | PARTIAL | Full-quantity quote-touch simulation; no depth, queue priority or partial fills |
| Several months of forward paper testing | NOT DONE | Requires elapsed time and actual collected observations; no real money needed |
| Positive edge after costs | NOT VERIFIED | Automated fixture profits do not demonstrate profitability |
| Real broker adapter/account reconciliation | NOT DONE | No broker/account specification selected; separate existing SaucerSwap testnet flow is not this adapter |
| Small live-money operation with human approval | NOT DONE | No live mode enabled |
| Weekly Reviewer agent | SKIPPED | As requested |
| Compact Council panel and stable Debugger/Settings controls | PASS | Desktop/mobile smoke check; modal opens outside toolbar layout |

## Test evidence

- Most recent full `pnpm test`: **332 passed** — 14 swap, 50 API, 268 web.
- Fresh targeted recheck: **94 passed**, including actual browser news delivery,
  Mira, role transport, approvals, paper entry/exit and persistence.
- Fresh `pnpm typecheck`, `pnpm check`, and `git diff --check`: PASS.
- Most recent `pnpm build`: PASS; existing bundle-size/browser-externalization
  warnings remain, not build errors.
- Live read-only `/api/council/market` check: HTTP 200; BTC, ETH and HBAR quotes
  were under one minute old and all had supplied fundamentals.
- Live RSS checks: both configured publishers returned HTTP 200 and parseable feeds.

The browser's fixed worked example produced BUY then SELL fills, zero remaining
positions and USD 10,091.51 virtual cash after modeled costs. This is fixture
arithmetic, not a real-market trading result.

## Bug found during end-to-end testing

`NewsCity` dropped `publishedAt` and `articleUrl` before the Mailbox received an
article. Source confirmation therefore rejected otherwise valid input. The
handoff now preserves both fields. A small delivery regression and a browser
test cover the real path; confirmation rules were not weakened.

## Operational limits

- Paper trading does not need a funded account or a real-money deposit.
- Actual model calls still require working Completion Settings; their connection
  must be checked separately from controlled-response automated tests.
- Keep the browser open for quote polling and simulated exits.
- Fake News without publication/source metadata is deliberately ineligible for
  source confirmation; it is not made tradable by adding money.
- Do not use this test status as authorization to enable real-money trading.

Behavior and setup: [AI Council feature documentation](../../docs/features/ai-council.md).
