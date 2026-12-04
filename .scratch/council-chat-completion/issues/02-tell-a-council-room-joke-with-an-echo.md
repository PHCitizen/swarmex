# 02: Tell a Council Room joke with an echo completion

Type: task

**What to build:** Add an independent extension that turns a council start into one Character speaking a completion result. Prove the behavior using an injected completion class that echoes the prompt, without using a provider.

**Blocked by:** 01 (Acknowledge Character moves).

**Status:** ready-for-agent

- [ ] On an eligible council start, the extension picks one Character randomly from the injected roster. Both Run Demo and the debugger's Council Start can trigger it.
- [ ] The selected Character can proceed immediately if already seated in their assigned Council Room chair. Otherwise, wait for their correlated seating acknowledgment, not the other Characters or a timer. Ignore unrelated acknowledgments; a matching move error ends the attempt without speech.
- [ ] The selected Character's Agent requests one short joke through the injected completion instance. On success, dispatch one speech event for that same Character. A rejected completion produces no joke and does not change the script.
- [ ] Ignore additional council starts while an attempt is pending, allow another start after it ends, and prevent late speech after teardown.
- [ ] Use the real game feed, a fixed random pick, and an echo completion class. Assert the request timing and addressed speech; retain the existing scripted dialogue tests.
