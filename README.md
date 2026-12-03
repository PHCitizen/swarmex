# Swarmex

The building demo runs entirely in the browser. Three Characters start idle at the Frontdesk. Select **Run Demo** to watch them walk to their assigned chairs in the Council Room.

Use Node.js `24.22.3` and pnpm `12.18.0`:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. No backend is needed.

```sh
pnpm check
pnpm typecheck
pnpm build
pnpm --filter @swarmex/web exec playwright install chromium
pnpm test
```

The feed integration tests, browser smoke test, and Playwright configuration live in `apps/web`.

## Parallel chat prototype

Run `pnpm dev` and open `/prototype/chat/`. Choose one provider/model per connection:

- **OpenAI-compatible:** enter the API base URL (including `/v1` if required), model ID, and API key. The endpoint must support streaming Chat Completions and allow the page's origin via CORS. Use HTTPS or a loopback HTTP URL.
- **OpenAI Codex:** select a model and paste a current Codex OAuth access token, not an OpenAI API key. The prototype does not sign in or refresh tokens.

Open two chats and send a prompt in each to see them run independently. Reload and re-enter the same connection settings to restore chats and retry interrupted work. The browser saves chat data in IndexedDB; credentials are kept only in memory. No app backend is used.
