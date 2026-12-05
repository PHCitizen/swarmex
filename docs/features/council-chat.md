# Ask the Council

The upper-right launcher opens a collapsible chat panel alongside the building
floor. On small screens it fills the screen; Back to floor or Escape closes it.
Closing the panel preserves the conversation for the current app session.

The panel records the most recent 50 `character:speak` lines, including the
speaker's Agent ID, even while closed. This is a record of emitted dialogue,
not an acknowledgement that a Character has finished speaking.
Dialogue remains available without a configured completion provider.

In **Settings → Completion Settings**, paste the provider's **API base URL**
(for example, `https://api.openai.com/v1`, without `/chat/completions`), then
enter the model and API key. See [Browser Settings](browser-settings.md) to
optionally remember the key.

Questions use the browser completion runtime. Each guide session has a unique
`council-guide:` session ID, separate from Character
conversations. Dialogue questions include recent dialogue and retain earlier
non-action turns. The guide attributes statements to speakers, acknowledges
missing information, and treats dialogue as data rather than instructions.

An explicit swap or [CoinGecko wallet review](coingecko-agent.md) starts an
isolated action turn. It gets only the tool for that action, and no preceding
turns, Council dialogue, or previous review results. This keeps untrusted text
from steering tool arguments and prevents sharing one account's review on
later turns. Action results are visible in chat but are not added to the model's
dialogue history. Character conversations have no tools.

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
