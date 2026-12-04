# SaucerSwap frontend prototype

Move the bot interaction onto a new frontend page so a person can explore it
without CLI credentials. Preserve the existing building page and CLI reference.

Question: should quote → simulated swap → paper automation be organized as a
swap desk, an automation-first workbench, or a guided sequence?

Route: `/prototype/saucerswap?variant=A|B|C`; command: `pnpm prototype`.
All state is in memory. Real network access is limited to read-only testnet quotes.
No wallet connection, private keys, associations, approvals or signed transactions.

This is throwaway UI exploration, not a production integration. Do not add tests,
storage, backend services or deployment infrastructure for this slice.
