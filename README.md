# Swarmex

The building demo runs entirely in the browser. Three Characters start idle at the Frontdesk. Select **Run Demo** to watch them walk to their assigned chairs in the Council Room.

Use Node.js `24.22.3` and pnpm `12.18.0`:

```sh
pnpm install --frozen-lockfile
pnpm dev:web
```

Open the local URL printed by Vite. The building demo doesn't need a backend.

```sh
pnpm check
pnpm typecheck
pnpm build
pnpm --filter @swarmex/web exec playwright install chromium
pnpm test
```

The feed integration tests, browser smoke test, and Playwright configuration live in `apps/web`.

## Parallel chat prototype

Copy the example config once, then run the frontend and Node proxy together from the repo root:

```sh
cp -n apps/proxy/config.example.json apps/proxy/config.json
pnpm dev
```

Vite forwards `/api/provider-proxy` to Node on `127.0.0.1:8787`. The browser calls the same origin it loaded the page from, so no provider CORS headers are needed. To run just Node, use `pnpm dev:proxy`.

Edit the gitignored `apps/proxy/config.json` to list your provider origins, then restart the proxy after changes. Each entry is `{ "protocol": "https", "host": "www.google.com" }`: this allows any path on `https://www.google.com`, but not `https://google.com`, HTTP, or another port. Include a port in `host` when using a non-default port. The proxy won't follow redirects. Keep Vite and the proxy local; this prototype does not authenticate proxy clients.

Open `/prototype/chat/` on the Vite URL. Choose one provider/model per connection:

- **OpenAI-compatible:** enter the API base URL (including `/v1` if required) or the full `/chat/completions` endpoint, plus the model ID and API key. The endpoint must support streaming Chat Completions. Use HTTPS or a loopback HTTP URL.
- **OpenAI Codex:** select a model and paste a current Codex OAuth access token, not an OpenAI API key. Allow `https://chatgpt.com` in the proxy config. The prototype does not sign in or refresh tokens.

Open two chats and send a prompt in each to see them run independently. Pi Durable saves conversations and pending runs in the browser’s IndexedDB, scoped to the provider endpoint and model. On the same browser profile and app URL, reload and reconnect to the same endpoint and model to restore chats and retry interrupted work. Nothing runs while the page is closed.

Ask Pi to “roll a die” with a model that supports tool calling. Pi can call `roll_dice`, which takes no arguments and returns a random integer from 1 to 6 in the browser.

The app asks the browser to protect this storage from automatic eviction. If the browser declines, storage still works across reloads but may be evicted under storage pressure. Clearing site data deletes the chats. Credentials are forwarded to the provider but not saved.
