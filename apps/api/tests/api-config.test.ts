import assert from "node:assert/strict";
import { test } from "node:test";
import { parseApiConfig } from "../src/api-config";

test("the API config accepts feed ingestion and fake news together", () => {
  const config = {
    allowedHosts: [{ protocol: "https", host: "api.example.com" }],
    news: {
      databasePath: "./news.sqlite",
      sources: [
        {
          url: "https://example.com/feed",
          displayName: "Example Wire",
          pollIntervalMs: 60_000,
        },
      ],
    },
    fakeNews: { news_id: ["Lantern Wire"], new_item_ms: 3_000 },
  };
  assert.deepEqual(parseApiConfig(config), config);
});

test("the API config rejects unknown keys at the root and in optional sections", () => {
  assert.throws(
    () => parseApiConfig({ allowedHosts: [], typo: true }),
    /Invalid API config at \/typo/,
  );
  assert.throws(
    () =>
      parseApiConfig({
        allowedHosts: [],
        fakeNews: { news_id: ["Lantern Wire"], new_item_ms: 3_000, typo: true },
      }),
    /Invalid API config at \/fakeNews\/typo/,
  );
});
