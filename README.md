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

## SaucerSwap testnet bot

### Frontend prototype

```sh
pnpm prototype
```

Open `/prototype/saucerswap` on the Vite URL. Three throwaway layouts are
shareable with `?variant=A` (swap desk), `?variant=B` (bot workbench), and
`?variant=C` (guided flow). Use the floating arrows or keyboard left/right to
switch in development.

No wallet or `.env` is needed. The page offers live read-only testnet quotes,
illustrative offline previews, simulated swaps, and an in-memory paper bot.
It never signs or submits transactions. Reload clears the session.

### CLI reference

The independent TypeScript CLI lives in [`apps/saucerswap-bot`](apps/saucerswap-bot/README.md).
It provides quote-first V2 swaps and bounded DCA/target-rate trades on **Hedera
testnet only**. See its README for setup, commands, and validation limitations.
Official-source findings are in
[`docs/research/saucerswap-testnet.md`](docs/research/saucerswap-testnet.md).
