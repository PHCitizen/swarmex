# Swarmex

The building demo runs entirely in the browser. Three Characters start idle at the Frontdesk. In development, open **Debugger** and select **Run Demo** to watch them walk to their assigned chairs in the Council Room. The debugger also lets you send events, inspect the event log, and show obstacles. Production renders only the floor.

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

The frontend tests and Playwright configuration live in `apps/web`.

Optional backend News ingestion and console logging are described in [News setup](docs/features/news.md#enable-ingestion-in-the-api-host).
