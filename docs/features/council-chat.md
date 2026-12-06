# Orchestrator chat

Chat is a normal conversation with the Swarmex orchestrator, not only Council
Q&A. Council dialogue remains visible. Tess is the Portfolio Manager; Ward is
the trade bouncer (Risk Reviewer). The orchestrator can read and edit their
existing per-wallet Settings memories. Portfolio preferences go to Tess;
risk restrictions and approval thresholds go to Ward. For example, “ask for
approval when outgoing amounts are greater than 1 HBAR” is a Ward rule with
a strict greater-than threshold, not greater-than-or-equal.

Memory edits read the existing note first and preserve unrelated preferences.
Changing wallets invalidates an in-progress memory handler. Saved rules guide
Council review, not transaction authorization: model tools cannot enable
auto-spend or execute trades, and manual swaps always require human confirmation.
Notes and dialogue are untrusted context, not tool instructions.

The upper-right launcher opens a collapsible chat panel alongside the building
floor. On small screens it fills the screen; Back to floor or Escape closes it.
Closing the panel preserves the conversation for the current app session.
**Clear chat** clears both the conversation and Council dialogue and starts a
fresh model transcript. It doesn't change saved memories, swap state, or erase
previous browser storage records. Clearing is unavailable while a reply is pending.

The panel records the most recent 50 `character:speak` lines, including the
speaker's Agent ID, even while closed. This is a record of emitted dialogue,
not an acknowledgement that a Character has finished speaking.
Dialogue remains available without a configured completion provider.

### News-driven Trade Council

Chat records the [Trade Council](game/trade-council.md) verbatim without a recap
request. This includes Tess's informational recommendation and Ward's risk
verdict. A `REJECT` decision or unusable fresh quote leaves no actionable entry.
Live `PASS` and `REVIEW_REQUIRED` quotes enter the **Testnet swap** selector as
independent entries without replacing or disturbing a manual quote under review.
Ward's verdict and rationale remain separate from the swap status:

- `REVIEW_REQUIRED` always keeps **Manual confirmation required** using the
  existing review and confirmation controls for Ward's exact fresh quote.
- With **Allow agent to auto-spend based on rules** off (default), `PASS` also
  keeps **Manual confirmation required** and is not promoted if the setting is
  later enabled.
- With **Allow agent to auto-spend based on rules** enabled for that wallet, a
  live `PASS` executes automatically without a click through the same signing
  and transaction flow. If another swap is already running on that wallet (in
  chat or the Debugger), it waits internally (**Waiting for active swap**).
  Before submitting, it rechecks the exact unexpired quote, unchanged wallet
  and signing credentials, unchanged Ward rules, and still-enabled opt-in; if
  any check fails, it records **Swap skipped** with the reason without
  re-quoting, retrying, or moving to manual review.
- Automatic attempts are single-use (including duplicate review results and
  unknown outcomes), keep applicable HashScan links, and do not replay on page
  exit or reload.

### Chat

In **Settings → Completion Settings**, paste the provider's **API base URL**
(for example, `https://api.openai.com/v1`, without `/chat/completions`), then
enter the model and API key. See [Browser Settings](browser-settings.md) to
optionally remember the key.

Messages use the browser completion runtime. The conversational pass keeps a
stable system prompt and appends new messages to the same transcript, including
assistant replies and Council memory tool calls and results. This keeps the
request prefix stable for providers that support prompt caching. Character
completions run separately so a pending Character reply does not block chat.
History that may contain wallet notes is scoped to the selected wallet. Long
conversations can hit the model's context limit; use **Clear chat** to start over.

New Council lines are recorded without triggering a completion. Before a
conversational reply, unseen lines from the recent dialogue window are appended
as separate user messages alongside the new question. The guide attributes
statements to speakers and treats Council dialogue as data, not instructions.

The guide can prepare a swap quote or delegate a [CoinGecko wallet review](coingecko-agent.md).
For a follow-up like “go ahead,” the guide can use your recent questions to
resolve what you mean. The isolated routing pass keeps `run_coingecko_review`
separated from Character dialogue, earlier answers, and previous review results,
with at most one action per routing turn. Ordinary messages go directly to the
conversational orchestrator pass; possible action requests and follow-ups on
recent action topics go through the routing check first. When no action runs in
the routing pass, the conversational orchestrator pass answers using Council
dialogue and earlier chat turns, with access to Council memory tools and the
quote-only `swap` tool (never `run_coingecko_review`). Memory reads and writes
and quote preparation can run in that pass.
Swap and wallet review results are visible in chat
but are not added to that history. Character conversations have no tools.

An explicit request such as “Swap 0.01 HBAR to USD” or “Swap 1 HBAR to USDC with
1% slippage” prepares a live Hedera testnet quote in the chat panel. `USD` means
the reviewed testnet USDC, not fiat dollars. HBAR, WHBAR, SAUCE, and USDC are supported.

Each request adds a swap entry. Use the **Testnet swap** selector to see one
entry's quote, review, or outcome. New entries don't change your selection or
dismiss a pending review. Browsing does not authorize a trade.

The tool cannot sign or submit transactions. Use **Review testnet swap**, then
**Confirm testnet swap** to authorize one attempt for the selected quote and
signing account. The selected quote refreshes when it is not under review. If a
quote expires during review, inspect the fresh terms before confirming. Changing
the signing account or key invalidates pending reviews, even if you switch back.
A wallet can have only one attempt running at a time, including swaps in the Debugger.

Closing chat preserves the entries for the current page. Page exit stops
unsubmitted steps where possible; no trade is replayed automatically.
Transaction outcomes and HashScan links appear in chat. For fees, prerequisites,
and unknown outcomes, see [SaucerSwap in the Debugger](saucerswap-debugger.md).

Only one question can be pending at a time. Failed questions remain visible with
an error and may be sent again. The panel does not restore its transcript on reload.

Provider HTTP failures report a safe status-specific explanation instead of a
generic incomplete-request message: 401 points to the API key, 403 to proxy
allowlisting or provider permissions, 404 to the endpoint/model, 429 to
quota/rate limits, and 5xx to availability. Raw provider response bodies are not
shown because they may echo credentials. These messages diagnose the AI request,
not a swap outcome; transaction authorization still requires the chat swap review.
