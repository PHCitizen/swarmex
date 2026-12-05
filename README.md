# Swarmex

The building demo runs entirely in the browser. Three Characters start idle at the Frontdesk. In development, open **Debugger** and select **Run Demo** to watch them walk to their assigned chairs in the Council Room. The debugger also lets you send events, inspect the event log, and show obstacles. Production renders only the floor.

Use Node.js `24.22.3`, pnpm `12.18.0`, and Bash:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. `pnpm dev` checks for a free API port before starting either server, then passes that port to the API and Vite’s `/api` proxy for this session only. It does not write an `.env` file.

```sh
pnpm dev --port 9000               # try API port 9000, then 9001, etc.
pnpm dev --port 9000 --strict-port  # fail if API port 9000 is taken
```

`--port` sets the API port, not Vite’s. It overrides `PORT`, which defaults to `8787`. The same options work with `pnpm dev:api`. If you run `pnpm dev:web` separately and your API isn’t on the default address, set `SWARMEX_API_URL` to the URL printed by the API.

Use `pnpm dev --host` to expose Vite on all interfaces, or `pnpm dev --host <address>` to choose a frontend bind address. This does not change where the API listens.

The API host rejects unexpected `Host` headers before routing to protect against DNS rebinding. Vite rewrites the header to match its API target. This check is separate from `config.json`’s `allowedHosts`, which controls outbound provider requests.

```sh
pnpm check
pnpm typecheck
pnpm build
pnpm --filter @swarmex/web exec playwright install chromium
pnpm test
```

The frontend tests and Playwright configuration live in `apps/web`.

Optional CoinGecko access and its server-side API key are described in [CoinGecko wallet review setup](docs/features/coingecko-agent.md#enable-market-data).

Optional backend News ingestion and console logging are described in [News setup](docs/features/news.md#enable-ingestion-in-the-api-host).
