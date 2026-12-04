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

### Browser swap desk

```sh
pnpm prototype
```

Open <http://127.0.0.1:4180/prototype/saucerswap> and select **Get live testnet
quote**. To take that quote once, enter the account ID and private key of a
funded **testnet** account, then select **Confirm testnet swap**. The bot does
not start. Demo prices are read-only.

**Start live testnet bot** is a separate action. Leave the page open for the bot
or a manual swap to finish. The browser signs in memory and submits directly to
Hedera testnet; no wallet or Swarmex API is needed. The key is not saved and the
field is cleared when signing starts.

See the [feature notes](docs/features/saucerswap-testnet-bot.md) for limits and
validation status.

### TypeScript library

The browser uses [`@swarmex/saucerswap`](packages/saucerswap/README.md),
a source-only library for quotes, swaps, and bounded trading plans. It requires
no separate build step.

Official-source findings are in
[`docs/research/saucerswap-testnet.md`](docs/research/saucerswap-testnet.md).
