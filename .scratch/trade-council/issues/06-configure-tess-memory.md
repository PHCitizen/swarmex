# 06: Give Tess user-managed memory

**What to build:** Let the user set the recommendation context Tess can read on future Council runs for the selected wallet.

**Blocked by:** 04: Turn the surviving signal into an informational quote

**Status:** ready-for-agent

- [ ] Settings shows an editable memory for Tess scoped to the selected wallet. Switching wallets does not copy notes across.
- [ ] Tess only reads her own memory; no agent can edit it. Notes are context, not current evidence and not a way to override Council gates or balance checks.
- [ ] Settings discloses that Tess’s notes may be sent to the configured completion provider during an automatic meeting.
- [ ] Direct tests verify per-wallet isolation and that the Tess role sees only the currently authorized notes without a write capability.

Spec: [Trade Council](../spec.md).
