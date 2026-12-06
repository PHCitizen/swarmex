# Ask the Council

The upper-right launcher opens a collapsible chat panel alongside the building
floor. On small screens it fills the screen; Back to floor or Escape closes it.
Closing the panel preserves the conversation for the current app session.

The panel records the most recent 50 `character:speak` lines, including the
speaker's Agent ID, even while closed. This is a record of emitted dialogue,
not an acknowledgement that a Character has finished speaking.
Dialogue remains available without a configured completion provider.

### News-driven debate

When Mira brings relevant news to the Council, Orin proposes at most one
signal using the CoinGecko market snapshot, and Sable challenges it. Mira
selects for relevance, not verification: unlabeled news is trusted upstream,
but items explicitly marked `UNCONFIRMED` or `FALSE` cannot support a signal.
The debate names gaps in market evidence, and an unresolved objection or
failed turn ends in a spoken `NO_TRADE` reason.

Chat records the debate verbatim, without a recap request. The configured
provider receives the relevant news and market evidence, not wallet data or
memory. The debate cannot request a quote or affect the separate manual swap flow.

### Ask a question

In **Settings → Completion Settings**, paste the provider's **API base URL**
(for example, `https://api.openai.com/v1`, without `/chat/completions`), then
enter the model and API key. See [Browser Settings](browser-settings.md) to
optionally remember the key.

Questions use the browser completion runtime. Each guide session has a unique
`council-guide:` session ID, separate from Character
conversations. Dialogue questions include recent dialogue and retain earlier
non-action turns. The guide attributes statements to speakers, acknowledges
missing information, and treats dialogue as data rather than instructions.

The guide can prepare a swap quote or delegate a [CoinGecko wallet review](coingecko-agent.md).
For a follow-up like “go ahead,” the guide can use your recent questions to
resolve what you mean. It cannot use Character dialogue, earlier answers, or
previous review results to choose or run a tool. At most one action can run per
turn. If no action is requested, a separate, tool-free pass answers using the
Council dialogue and earlier dialogue turns. Action results are visible in chat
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
