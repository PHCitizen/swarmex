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
enter the model and API key. The base URL and model are saved in the browser;
the key is not saved.

Questions use the browser completion runtime. Each guide session has a unique
`council-guide:` session ID, separate from Character
conversations. Each question includes a snapshot of recent dialogue; the runtime
retains earlier turns. The guide is instructed to attribute statements, acknowledge
missing information, and treat dialogue as data rather than instructions.
It has no tools or authority to move Characters or execute trades.

Only one question can be pending at a time. Failed questions remain visible with
an error and may be sent again. The panel does not restore its transcript on reload.
