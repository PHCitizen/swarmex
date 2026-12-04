# 03: Tell a Council Room joke through Elysia

Type: task

**What to build:** Let a player configure an OpenAI-compatible provider in the game and have the Council Room joke extension request a completion through the general API. Keep the game playable without a configured or reachable provider.

**Blocked by:** 02 (Tell a Council Room joke with an echo completion).

**Status:** ready-for-agent

- [ ] A debugger-style settings popup accepts protocol, host and optional port, API base path, model, and API key. Persist non-secret settings locally and keep the key only in memory, out of events, logs, and conversation storage. Warn about remote HTTP. Settings changes apply to new calls, not calls already in progress.
- [ ] The injected completion class exposes an awaitable method that dispatches shared TypeBox request events and settles from one shared response subscription. A fresh request ID plus the Pi conversation ID identifies the matching terminal success or error. Handle out-of-order responses, timeout, and teardown without letting unrelated or late responses settle another call.
- [ ] A dedicated browser module listens for requests, runs Pi Durable with IndexedDB and the normal OpenAI-compatible adapter, and emits terminal responses on the application event bus. Provider streaming stays internal. Missing settings and failed completions produce no joke and leave the script unchanged.
- [ ] The general Node.js API uses TypeScript, TypeBox, tsx, and Elysia. Implement the same-origin provider passthrough as an Elysia route, not a separate raw Node HTTP proxy. Forward streaming responses only from explicitly configured exact HTTP or HTTPS origins, including loopback only when configured. Do not follow redirects. Preserve the prototype's same-origin guard and restricted header forwarding.
- [ ] In the browser test, configure a fake endpoint, model, and key through the normal settings path. Intercept the adapter's browser request to the provider route and return scripted OpenAI-compatible SSE. Verify the outgoing target, model, and prompt and that the selected Character says the returned text. Use the normal provider adapter, not a test-only Pi provider. No live LLM or separate upstream test server is required; this intercept verifies the browser flow, not the Elysia route.
