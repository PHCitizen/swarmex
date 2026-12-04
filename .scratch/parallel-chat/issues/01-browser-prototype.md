# Parallel Pi conversations in the browser

Type: prototype
Status: needs-triage

Can independent Pi conversations stream in parallel and recover after a reload without an app backend?

Prototype: branch `prototype/parallel-pi-web-chat`, route `/prototype/chat/` (run `pnpm dev`). Open two chats using one provider/model, send to both, and reload during a response. Re-enter the same connection settings to recover.

## Answer so far

Yes with browser-intercepted provider responses: two requests were in flight at once, replies stayed with their respective chats, and the interrupted run retried after reopening IndexedDB. A second tab could not acquire the same store. The Codex adapter sent the expected bearer and account headers and consumed its SSE response. Authenticated live provider verification is still open.