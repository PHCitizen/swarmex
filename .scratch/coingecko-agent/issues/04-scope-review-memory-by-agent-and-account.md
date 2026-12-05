# 04: Remember review notes per agent and account

**What to build:** Let the CoinGecko agent read and write short review notes that survive reloads in the current browser, without mixing notes from different accounts or agents.

**Blocked by:** 03: Review candidates with the CoinGecko agent

**Status:** ready-for-agent

- [ ] The reusable tool binds to a caller-supplied string identifier at setup. The tool schema allows read and write but gives the model no way to choose or change the namespace.
- [ ] The CoinGecko reviewer gets a browser-local agent-and-account namespace. The orchestrator and game Characters do not receive the CoinGecko memory tool.
- [ ] Notes are bounded plain text and treated as untrusted context, not instructions or evidence that overrides live results. Do not expose namespace identifiers to the model or put credentials in memory. The chat disclosure covers notes read by the reviewer.
- [ ] An in-flight review invalidated by an account switch cannot write notes into the new account's namespace or commit a late result.
- [ ] Tests cover schema validation, handler delegation and errors, persistence across runs, agent and account isolation, and account-switch behavior.
