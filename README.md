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
