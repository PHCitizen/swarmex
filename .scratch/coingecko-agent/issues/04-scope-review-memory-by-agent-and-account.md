# 04: Remember review notes per agent and account

**What to build:** Let the CoinGecko agent read and write short review notes that survive reloads in the current browser, without mixing notes from different accounts or agents.

Type: task
Blocked by: 03

**Status:** resolved

- [x] The reusable tool binds to a caller-supplied string identifier at setup. The tool schema allows read and write but gives the model no way to choose or change the namespace.
- [x] The CoinGecko reviewer gets a browser-local agent-and-account namespace. The orchestrator and game Characters do not receive the CoinGecko memory tool.
- [x] Notes are bounded plain text and treated as untrusted context, not instructions or evidence that overrides live results. Do not expose namespace identifiers to the model or put credentials in memory. The chat disclosure covers notes read by the reviewer.
- [x] An in-flight review invalidated by an account switch cannot write notes into the new account's namespace or commit a late result.
- [x] Tests cover schema validation, handler delegation and errors, persistence across runs, agent and account isolation, and account-switch behavior.

## Answer

Integrated in `133800c`: Persist bounded untrusted notes per reviewer and selected account, with a bound scope and late-write protection. Post-review changes at `6f719bd` hash browser storage keys and keep scope out of model inputs. Direct tool and headless tests verify persistence, isolation, and invalidation.
