# 06: Give Tess user-managed memory

**What to build:** Let the user set the recommendation context Tess can read on future Council runs for the selected wallet.

**Blocked by:** 04: Turn the surviving signal into an informational quote

**Status:** resolved

- [x] Settings shows an editable memory for Tess scoped to the selected wallet. Switching wallets does not copy notes across.
- [x] Tess only reads her own memory; no agent can edit it. Notes are context, not current evidence and not a way to override Council gates or balance checks.
- [x] Settings discloses that Tess’s notes may be sent to the configured completion provider during an automatic meeting.
- [x] Direct tests verify per-wallet isolation and that the Tess role sees only the currently authorized notes without a write capability.

Spec: [Trade Council](../spec.md).

## Answer

Added wallet-scoped, user-managed memory for Tess (`apps/web/src/settings/council-memory.ts`, `apps/web/src/settings/app-settings.ts`), editable in Council Settings (`apps/web/src/settings/settings-control.tsx`, `apps/web/src/settings/style.css`) with per-wallet switching that loads each wallet's stored notes without copying across wallets, and updated `councilWalletDisclosure` to disclose that Tess's recommendation notes may be sent to the configured completion provider during an automatic Council meeting. Exposed a parameterless, frozen read-only reader (`AppSettings.tessMemoryReader`: `{ read: () => string | null }`) through `apps/web/src/main.tsx` -> `apps/web/src/game/game.ts` -> `apps/web/src/game/council/portfolio-manager.ts`, verifying wallet continuity before and after reading and instructing Tess to treat `memory` strictly as preference context without overriding Council gates or balance checks. Updated `docs/features/browser-settings.md` and verified with direct tests in `apps/web/tests/completion-settings.spec.ts`, `apps/web/tests/signing-session.spec.ts`, and `apps/web/tests/trade-council.spec.ts`, `pnpm typecheck`, Biome checks on touched files, and `pnpm test`.
