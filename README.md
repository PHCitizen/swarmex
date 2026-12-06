# Swarmex

The building demo runs entirely in the browser. Three Characters start idle at the Frontdesk. In development, open **Debugger** and select **Run Demo** to watch them walk to their assigned chairs in the Council Room. The debugger also lets you send events, inspect the event log, and show obstacles. Production renders only the floor.

## Local setup

Use Node.js `24.22.3`, pnpm `12.18.0`, and Bash. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. The basic demo needs no `.env` file, API key, or JSON config.

### API configuration (`apps/api/config.json`)

Copy the [example config](apps/api/config.example.json) if you want chat or News. If you already have a local config, edit it instead of overwriting it.

```sh
cp -n apps/api/config.example.json apps/api/config.json
```

The example enables both live feeds and fake headlines. The type below describes the config shape; keep the actual file in JSON, without comments. Restart the API after editing it.

```typescript
type ApiConfig = {
  // AI chat completion are routed to the server to fix CORS
  allowedHosts: {
    protocol: "http" | "https";
    host: string; // e.g. "api.openai.com" or "localhost:11434"; no scheme or path.
  }[];

  // Live RSS/Atom ingestion. Omit to disable it.
  news?: {
    databasePath: string; // SQLite file; relative to apps/api with the package scripts.
    sources: {
      url: string; // Absolute HTTP(S) feed URL, without credentials or a fragment.
      displayName: string; // Non-blank publisher name shown in the app.
      pollIntervalMs: number;
    }[];
    manualTestIngestion?: boolean; // Create manually authored test items on localhost:5174/manual-news
  };

  // Synthetic headlines for local development. Omit to disable them.
  fakeNews?: {
    news_id: string[]; // At least one non-blank outlet name.
    new_item_ms: number;
  };
};
```

After allowlisting a provider, set its base URL, model, and key in [Completion Settings](docs/features/council-chat.md#chat). See [live News setup](docs/features/news.md#enable-ingestion-in-the-api-host) and [fake news setup](docs/features/news.md#generate-fake-news-for-local-development) for examples.

A missing config file starts the API without an allowlist or News; an invalid config stops startup. `apps/api/config.json` is ignored by Git. Keep credentials out of this JSON file.

### Environment variables

Add COINGECKO api key

```dotenv
COINGECKO_API_KEY=your-demo-api-key
```

### Choose a port or run the servers separately

```sh
pnpm dev --port 9000                # try API port 9000, then 9001, etc.
pnpm dev --port 9000 --strict-port  # fail if API port 9000 is taken
pnpm dev --host                     # expose Vite on all interfaces; API stays local by default
```

## Development checks

```sh
pnpm check
pnpm typecheck
pnpm build
pnpm --filter @swarmex/web exec playwright install chromium
pnpm test
```

The frontend tests and Playwright configuration live in `apps/web`.
