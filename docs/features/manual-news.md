# Manual news

Use the manual news page to send a simulated [News Item](../contexts/news/GLOSSARY.md) through the same ingestion path as a polled item.

## Set up an isolated test instance

Manual submission is off by default. Use a separate test API and SQLite file; never enable this option on a live instance or point the test instance at a live News database. A minimal API config is:

```json
{
  "allowedHosts": [],
  "news": {
    "databasePath": "./manual-test-news.sqlite",
    "manualTestIngestion": true,
    "sources": []
  }
}
```

Select that config with `SWARMEX_API_CONFIG`. If the test API runs on a different address from the default `http://127.0.0.1:8787`, set `SWARMEX_API_URL` when starting the web app so both the game and the manual page use the same test instance. Add [feed entries](news.md#enable-ingestion-in-the-api-host) if the test also needs polled News Items.

## Send an item

Open `/manual-news` on the web app and choose **Add News Preset**. Enter a source display name, an absolute HTTP(S) source URL without credentials or a fragment, and a headline. The URL is attribution only; it is not fetched.

Presets save automatically in this browser, including incomplete drafts. Press **Send** on the card you want to submit. Only that card sends, and it shows its own result without clearing the draft. Use **Delete** to remove a preset from this browser; this does not remove any previously submitted News Items.

A successful send commits one item before emitting `news:added`, then emits `news:item` for live delivery. Each send gets a fresh identity. To observe live delivery in the game, keep the game open in another tab: the stream does not replay stored items. A successful submission confirms storage, not a Council verdict.
