# 02: Show Ward’s verdict on a fresh quote

**What to build:** Let Ward, the Risk Reviewer, receive Tess’s actionable recommendation, request a fresh quote, and explain the verdict on those terms in chat. This slice is informational only.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Ward’s active review alone can use the quote-only `swap` tool, once, for Tess’s exact pair and input amount. Ward receives the fresh matching quote before deciding; Tess’s informational quote is not a substitute. No tool runs for `NO_TRADE`.
- [x] Show Ward’s structured `PASS`, `REVIEW_REQUIRED`, or `REJECT` with rationale through the existing dialogue flow. An explicit prohibition takes precedence over an approval rule; missing rules, insufficient evidence, invalid results, and timeouts require review.
- [x] If there is no usable fresh quote, show the reason without actionable controls. Duplicate results or late responses from an ended or invalidated review cannot create a new decision. Do not expose signing credentials or full holdings to Ward.
- [x] The provisional quote never enters the chat swap list or triggers execution in this slice. Headless Trade Council and direct tool tests distinguish the old and fresh quotes, exercise verdicts and failures, and prove the tool’s scope and delegation.

## Answer

Added `createWardSwapTool` / `createWardTools` in `apps/web/src/agent-tools/ward-swap.ts` and `index.ts`, backed by a plain-TypeScript `WardSwapSession` adapter (`apps/web/src/game/council/ward-swap.ts`) sharing quote validation with Tess (`apps/web/src/game/council/swap-quote.ts`). `risk-review.ts` withholds Tess's informational quote, attaches `wardSwap` only to active `council-ward:*` reviews, requires a live matching fresh quote before accepting `PASS`, `REVIEW_REQUIRED`, or `REJECT`, and falls back to `REVIEW_REQUIRED` on missing rules, missing/unusable/expired fresh quotes, insufficient evidence, invalid output, timeout, or wallet switch. `packages/events/src/events/chat-completion.ts`, `EventChatCompletion`, and `browser-completion-runtime.ts` bridge `chat:ward-quote-request` / `chat:ward-quote-succeeded` / `chat:ward-quote-failed` so `pi-durable` exposes the quote-only `swap` tool solely to an active Ward review without touching `SwapEntries` or credentials.
