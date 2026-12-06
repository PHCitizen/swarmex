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
Council review, not transaction authorization: manual swap confirmation remains
required. Notes and dialogue are untrusted context, not tool instructions.

The upper-right launcher opens a collapsible chat panel alongside the building
floor. On small screens it fills the screen; Back to floor or Escape closes it.
Closing the panel preserves the conversation for the current app session.

The panel records the most recent 50 `character:speak` lines, including the
speaker's Agent ID, even while closed. This is a record of emitted dialogue,
not an acknowledgement that a Character has finished speaking.
Dialogue remains available without a configured completion provider.

### News-driven Trade Council

Chat records the [Trade Council](game/trade-council.md) verbatim without a recap
request. This includes Tess's informational recommendation and Ward's risk
verdict, if there is a usable quote. Ward's `PASS` means no concern was found
under the user's rules; neither the quote nor the verdict authorizes or
pre-fills a manual swap.

### Chat

In **Settings → Completion Settings**, paste the provider's **API base URL**
(for example, `https://api.openai.com/v1`, without `/chat/completions`), then
enter the model and API key. See [Browser Settings](browser-settings.md) to
optionally remember the key.

Messages use the browser completion runtime. Each orchestrator session has a unique
`council-guide:` session ID, separate from Character
conversations. Dialogue questions include recent dialogue and retain earlier
non-action turns. The guide attributes statements to speakers, acknowledges
missing information, and treats dialogue as data rather than instructions.

The guide can prepare a swap quote or delegate a [CoinGecko wallet review](coingecko-agent.md).
For a follow-up like “go ahead,” the guide can use your recent questions to
resolve what you mean. It cannot use Character dialogue, earlier answers, or
previous review results to choose or run a tool. At most one action can run per
turn. If no swap or wallet review is requested, a separate conversational pass
answers using Council dialogue and earlier chat turns, with access only to
Council memory tools. Memory reads and writes can run together in that pass.
Swap and wallet review results are visible in chat
but are not added to that history. Character conversations have no tools.

An explicit request such as “Swap 0.01 HBAR to USD” or “Swap 1 HBAR to USDC with
1% slippage” prepares a live Hedera testnet quote in the chat panel. `USD` means
the reviewed testnet USDC, not fiat dollars. HBAR, WHBAR, SAUCE, and USDC are supported.

The tool cannot sign or submit transactions. Use **Review testnet swap**, then
**Confirm testnet swap** in chat to authorize one attempt using Swap Settings.
Chat and the Debugger reuse the same quote, review, and execution implementation.
They share the page-local Signing Session, but keep independent quotes and attempts.
Changing credentials or replacing a quote invalidates its confirmation. Closing
chat preserves its swap state; page exit stops unsubmitted steps where possible. No trade is replayed automatically.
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
