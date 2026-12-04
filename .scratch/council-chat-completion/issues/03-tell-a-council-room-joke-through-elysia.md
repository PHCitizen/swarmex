# 03: Tell a Council Room joke through Elysia

Type: task

**What to build:** Let a player configure an OpenAI-compatible provider in the game and have the Council Room joke extension request a completion through the general API. Keep the game playable without a configured or reachable provider.

**Blocked by:** 02 (Tell a Council Room joke with an echo completion).

**Status:** resolved

- [x] A debugger-style settings popup accepts protocol, host and optional port, API base path, model, and API key. Persist non-secret settings locally and keep the key only in memory, out of events, logs, and conversation storage. Warn about remote HTTP. Settings changes apply to new calls, not calls already in progress.
- [x] The injected completion class exposes an awaitable method that dispatches shared TypeBox request events and settles from one shared response subscription. A fresh request ID plus the Pi conversation ID identifies the matching terminal success or error. Handle out-of-order responses, timeout, and teardown without letting unrelated or late responses settle another call.
- [x] A dedicated browser module listens for requests, runs Pi Durable with IndexedDB and the normal OpenAI-compatible adapter, and emits terminal responses on the application event bus. Provider streaming stays internal. Missing settings and failed completions produce no joke and leave the script unchanged.
- [x] The general Node.js API uses TypeScript, TypeBox, tsx, and Elysia. Implement the same-origin provider passthrough as an Elysia route, not a separate raw Node HTTP proxy. Forward streaming responses only from explicitly configured exact HTTP or HTTPS origins, including loopback only when configured. Do not follow redirects. Preserve the prototype's same-origin guard and restricted header forwarding.
- [x] In the browser test, configure a fake endpoint, model, and key through the normal settings path. Intercept the adapter's browser request to the provider route and return scripted OpenAI-compatible SSE. Verify the outgoing target, model, and prompt and that the selected Character says the returned text. Use the normal provider adapter, not a test-only Pi provider. No live LLM or separate upstream test server is required; this intercept verifies the browser flow, not the Elysia route.

## Answer

Implemented the full browser-to-provider completion path while keeping the demo playable without a provider.

- **Shared contracts:** `packages/events/src/events/chat-completion.ts` defines TypeBox `chat:completion-request`, `chat:completion-succeeded`, and `chat:completion-failed` events, registered in the shared event union.
- **Awaitable completion:** `apps/web/src/game/completion/event-chat-completion.ts` dispatches requests with fresh IDs, subscribes once to both terminal events, and settles only on a matching `requestId` + `sessionId`. It covers out-of-order responses, timeouts, duplicate/late responses, and teardown.
- **Settings:** `apps/web/src/chat/completion-settings.ts` persists only protocol/host/port/base path/model in localStorage; the API key stays in memory. It validates and builds the provider URL, detects remote HTTP, and exposes a subscribable store so each request snapshots settings.
- **Browser runtime:** `apps/web/src/chat/browser-completion-runtime.ts` listens for completion requests, runs one Pi Durable harness per settings fingerprint with IndexedDB, and uses the normal OpenAI-compatible adapter with a proxy-bound fetch. Missing settings or failures emit a terminal error with the key redacted.
- **UI wiring:** a debugger **Completion Settings** dialog edits the settings, shows remote-HTTP and validation warnings; main app wiring injects `EventChatCompletion` into the demo and starts the browser runtime.
- **API:** `apps/api` is an Elysia + TypeScript + TypeBox service run with `tsx`. `/api/provider-proxy` enforces same-origin requests, an exact-origin allowlist from `config.json`, restricted headers, no redirects, and streaming passthrough. `vite` proxies `/api` to `127.0.0.1:8787`.
- **Tests:** unit tests cover the event correlation, settings persistence/validation, allowlist, proxy forwarding/streaming, and denial cases. The Playwright test configures a fake provider through the settings UI, intercepts the provider route with scripted OpenAI SSE, verifies the target/model/prompt, and asserts a seated Character speaks the returned joke.

Verification: `pnpm typecheck`, `pnpm test` (3 API + 38 web tests), `pnpm build`, and Biome (with CRLF) all pass.
