# AI Council

The AI proposes; plain code decides what is allowed. The application runs an
end-to-end **paper account**, not a live broker account. There is no proven edge.

## Flow

```text
RSS/Atom → Mira's existing prefilter → Council gathering
         → Human source confirmation → Scout → Analyst → Skeptic → Portfolio Manager
         → Risk Gate (code) → Human order approval → Paper Broker (code)
                                                     ↓
                                  Journal + portfolio + protective exits
                                  Buy-and-hold / Analyst-only comparison
```

The Verifier and weekly Reviewer agents remain intentionally skipped. A human
must open the original article links, check the claims, and supply source facts
or fundamentals before the structured council runs. Confirmation is an explicit
human attestation, **not** a guarantee that news is true. No model can mark news
confirmed, override a Skeptic `BLOCK`, approve an order, or access signing keys.

## Run it

1. Run `pnpm dev` with News sources configured as described in [News](news.md).
2. Configure a completion provider in **Open settings**.
3. Click the **AI Council** launcher to open its dedicated panel. The launcher
   shows Paper, Halted or Review; opening it does not move Debugger or Settings.
   The panel separates account totals, status and safety controls from collapsed
   role settings and reports/exports. Close it with **Close Council** or Escape.
   A new virtual account starts at USD 10,000.
4. Optionally set separate Scout, Analyst, Skeptic and Portfolio Manager model IDs.
   Blank IDs use the model in Completion Settings. Choose the cheap Scout and
   strongest Analyst yourself; the app cannot determine which provider model is
   strongest or cheapest.
5. When Mira raises news, inspect the original source links and publication
   times. Enter the source facts/fundamentals you checked, then confirm or reject.
6. Review any eligible paper order's ticker, action, quantity, limit, stop, target
   and holding period. **Approve this paper order** is required for submission.
   The risk gate refreshes market/account data and rechecks policy on approval.
7. Use **Compare paper strategies**, **Export comparison**, and
   **Export council journal** to examine results.

An absent article link or missing, future or stale publication timestamp cannot
be confirmed. Old stored articles without metadata remain ineligible. Fake news
does not get manufactured timestamps or automatic confirmation.

The browser must remain open for quote polling and simulated protective exits.
Background tabs may be throttled. On reopening, the account resumes from its last
durable transaction and processes current quotes; it does not invent fills from
the time the app was closed. This is not an unattended live-trading service.

## News and market data

RSS/Atom ingestion preserves publication times and article URLs through SQLite,
`news:item`, the Mailbox and `council:start.newsItems`. Existing SQLite databases
are migrated without rewriting deduplicated historical items.

`GET /api/council/market` reads fixed public endpoints for BTC-USD, ETH-USD and
HBAR-USD. Coinbase Exchange supplies product quantity increments, best bid/ask,
24-hour volume/open and completed hourly closes. Quote age is measured from the
upstream timestamp, not reset when served from cache. Concurrent reads coalesce;
the short cache cannot extend the one-minute quote-age limit. No user-controlled
upstream URLs or broker credentials are accepted.

CoinGecko's public markets response supplies market cap and circulating/total
supply when available and timestamped within one hour. Unavailable fundamentals
are explicitly `null`; source notes supplied by the human remain separate data.
Missing data is never replaced with model memory or display-only spot prices.
The existing CoinGecko wallet-review feature is unchanged.

## Roles and prompts

`apps/web/src/agents/council/contracts.ts` owns the four JSON schemas and shared
untrusted-news instructions. Each role receives supplied context and preceding
outputs in a fresh, tool-free conversation. Invalid JSON/schema output fails
closed; no repair agent is permitted to manufacture a valid trade.

Mira's existing summary/qualifying-headline prefilter remains intact. Its
`council:start` event includes original source metadata; the structured Scout
adds the requested tickers, event type, publication time and novelty output.
Mira's rejected batches are journaled too. A rejected Scout stops later stages.

Mira voices Scout, Orin voices Analyst and Portfolio Manager, and Sable voices
Skeptic. These are separate roles/conversations, not extra Characters. Trading
does not wait for the Council Room's seating/briefing animation. The chat guide
can describe the emitted dialogue but cannot authorize trades from it.

`max_hold` is an integer duration such as `12h` or `3d`. Unknown numeric fields
are `null`; confidence does not affect position size. Role model IDs travel
through the completion event contract; only code-owned council/news-reader
requests can select a configured model. No broker or signing tool is installed
for these conversations.

## Risk policy

`risk.ts` enforces:

- Maximum 0.5% equity risk per trade, including configured fee/slippage allowances,
  divided by entry-to-stop distance and rounded down to the asset quantity step.
- A 2% loss relative to the UTC day-start equity. The loss halt remains latched
  through an intraday recovery; it can be resumed only after the next UTC day.
  The first overnight quote gap counts against the carried day-start equity.
- Maximum 10% exposure per ticker and 50% gross exposure, including pending
  orders. Existing positions must close before reopening the same ticker.
- Watchlist-only limit orders, one pending order per ticker, persistent signal
  deduplication, and no opposite-position creation by SELL/COVER.
- Confirmed news, passing Scout, no Skeptic `BLOCK`, and no Analyst `NO_TRADE`.
- At most one-hour-old signal/publication data, one-minute-old account/quotes,
  0.5% bid/ask spread, and holding periods from one hour to seven days.
- Valid entry/stop/target relationships; no invented account equity or prices.

Approval refreshes these facts; it cannot silently increase the reviewed
quantity. At simulated fill time the broker rechecks brackets, risk and exposure
capacity. A price gap past the entry's stop/target cancels the opening order
instead of opening an already-invalid thesis.

Stops do not guarantee the risk budget. Gaps, wider spreads and execution costs
can cause a larger loss.

## Paper account and execution

`paper-broker.ts` owns cash, signed positions, working orders, fees, estimated
model costs, daily equity and fill accounting. Short positions are synthetic
paper positions, not a claim that Coinbase or any live account permits borrowing.

Orders do not fill merely because a model proposes them. Fresh quotes must reach
their approved limit. Full-quantity buys/covers use ask plus configured slippage;
sells/shorts use bid minus slippage. A fill outside the approved limit is not
allowed. This quote-touch simulation does **not** model order-book depth,
partial fills, queue priority, borrow/funding costs or venue-specific fees.

Opening fills install code-owned stop-loss, take-profit and maximum-hold rules.
Each subsequent quote checks these rules. A trigger creates a quote-priced limit
closing order and records its simulated fill at the available price, not the
original stop price. A protective exit replaces a discretionary close for that
ticker, so a position cannot be closed twice.

**Halt new orders** cancels working discretionary orders and prevents entries,
but fresh quotes continue driving protective exits. API/market, schema, provider,
position or journal failures also halt new trading. After inspecting the cause,
refresh data and explicitly **Resume after inspection**. A daily-loss halt cannot
be bypassed by this button on the same day.

Mira's news reading is independent of the trading halt. A market outage or
manual order halt must not put her to sleep: she can still read and journal
headlines with a configured completion provider, while trading remains blocked.
News she raises waits for the trading session to resume. Missing completion
settings, an unavailable/closed council session, or failed journal persistence
still disables news review; unread items stay in the Mailbox.

Closing/reloading the page does not reset the balance or replay completed orders.
Previously approved working paper orders can match only a fresh post-restart
quote. A restored account is validated; malformed accounting state fails closed.

## Persistence and audit

The application holds an exclusive Web Lock for the paper-account lifetime.
Another tab cannot run the same account concurrently. Localhost or HTTPS and
browser support for Web Locks/IndexedDB are required; startup fails closed if
they are unavailable.

`journal.ts` appends strict IndexedDB transactions in
`swarmex:ai-council:journal:v2`. Legacy local-storage journal entries are imported
on the first open, without deleting the original journal. Model requests wait
for pending writes; order intents are flushed before submission. Broker
transactions include the complete next account state and their order, fill,
cancellation, mark, cost and halt events together. The last committed account
transaction is authoritative on restart.

Inputs, source confirmations, source notes, prompts, selected model IDs, raw
outputs, decisions, human approvals and paper-account transactions are
exportable. Provider exception bodies are excluded because they can contain
credentials. Signing/broker keys are not supplied to the council.

Browser storage is finite, editable and not a tamper-proof institutional audit
store. Persistence is requested from the browser; export regularly. A storage
failure halts rather than silently dropping records. A production live service
needs authenticated server-side auditing and authoritative broker reconciliation.

## Costs and comparisons

Default paper assumptions are 10 bps fee, 5 bps adverse slippage and an
**estimated** USD 0.01 per model call. Configure these for your situation.
The app does not claim these values match your venue or provider bill.
Execution assumptions cannot change while any strategy has open exposure;
model IDs and per-call cost estimates can be updated for subsequent requests.

The journal drives comparison reports for three independent USD 10,000 accounts:

- **council:** the full pipeline with human-approved orders, all council model
  cost estimates, and code-owned exits.
- **analyst-only:** the same Scout-selected, human-confirmed news and shared
  Analyst output, without Skeptic/Portfolio Manager decisions. An unambiguous
  affected ticker uses the direction with a fixed 5% stop, 10% target and
  24-hour hold under the same risk gate. It pays the estimated Analyst-call
  cost. This is a specified baseline strategy, not a second independent model run.
- **buy-and-hold:** equal-weight watchlist purchases on the first complete quote
  set, with entry fees/slippage and no model calls. It intentionally does not use
  the council's 50% strategy exposure cap.

Reports include observed quote days/updates, elapsed days, fills, open positions,
equity, net P&L/return, booked fees, model estimates and maximum drawdown.
Open positions are marked to bid/ask; future liquidation fees are not deducted.
Observed days distinguish actual samples from time spent with the browser closed.
The UI/report does not certify profitability or readiness for real money.

## Live trading boundary

There is deliberately **no live execution mode** and no hidden broker adapter
selected on your behalf. The existing human-approved Hedera testnet swap flow
remains separate. Choosing and implementing a real broker's authentication,
instrument/borrow rules, order lifecycle, reconciliation and human approval
requires that broker/account specification; a generic paper broker cannot
honestly stand in for it.

Before enabling real money, collect months of forward paper results and review
the net comparisons. Historical-news backtests alone are insufficient because
models may know later outcomes. Go live small with explicit approval per trade
only after broker-specific integration and testing.

## Validation

`apps/web/tests/paper-council-browser.spec.ts` drives the actual application
through its public news stream, completion transport, source confirmation, order
approval and journal download. It checks that no council order exists before
approval, a fresh quote fills the paper entry, a later quote triggers the target
exit, and reloading preserves cash without replaying model calls.

The browser test uses explicitly controlled news, quotes and AI responses, not
a funded account or billed model requests. It validates wiring and accounting,
not model reasoning or profitability. Live public-market availability and the
user's actual AI provider connection are separate checks.

The News City regression in `apps/web/tests/news-city.spec.ts` also checks that
delivery into the Mailbox preserves publication time and the original article
URL. Losing those fields must not be worked around by weakening source
confirmation or substituting discovery time.
