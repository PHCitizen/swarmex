import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://127.0.0.1:4173",
    browserName: "chromium",
    viewport: { width: 960, height: 720 },
    // Every spec except tests/welcome.spec.ts drives the city itself, so they
    // start as returning visitors: the front door is already behind them.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: "http://127.0.0.1:4173",
          localStorage: [{ name: "swarmex:entered", value: "1" }],
        },
      ],
    },
  },
  webServer: {
    command:
      "pnpm exec vite --host 127.0.0.1 --port 4173 --strictPort --bypass-lock",
    url: "http://127.0.0.1:4173",
  },
});
