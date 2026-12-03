# Swarmex

The building demo runs entirely in the browser. The current slice opens the floor with three idle Characters at the Frontdesk.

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

The browser smoke test and its Playwright configuration live in `apps/web`.
