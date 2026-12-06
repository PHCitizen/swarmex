import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { AppEvent } from "../src/app-event";
import { createNews } from "../src/news";

test("RSS metadata survives ingestion, events, SQLite restart and migration from the old table", async (t) => {
  const directory = await mkdtemp("/tmp/opencode/news-metadata-");
  const path = join(directory, "news.sqlite");
  const database = new DatabaseSync(path);
  database.exec(`CREATE TABLE news_items (
    cursor INTEGER PRIMARY KEY AUTOINCREMENT, source_url TEXT NOT NULL,
    identity TEXT NOT NULL, title TEXT NOT NULL, source_display_name TEXT NOT NULL,
    UNIQUE(source_url, identity))`);
  database.close();
  const server = createServer((_request, response) => {
    response.end(`<rss version="2.0"><channel><title>Source</title><link>https://company.example</link><description>News</description>
      <item><guid>release-1</guid><title>Release</title><link>https://company.example/release</link>
      <pubDate>Sat, 05 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>`);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const source = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/feed`,
    displayName: "Company",
    pollIntervalMs: 60_000,
  };
  const events = new AppEvent();
  let news = createNews({ databasePath: path, sources: [source], events });
  t.after(async () => {
    await news.stop();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  });
  const received = new Promise<{ publishedAt?: string; articleUrl?: string }>(
    (resolve) => events.addEventListener("news:item", resolve),
  );
  news.start();
  const item = await received;
  assert.equal(item.publishedAt, "2026-12-05T12:00:00.000Z");
  assert.equal(item.articleUrl, "https://company.example/release");
  await news.stop();
  news = createNews({ databasePath: path, sources: [source], events });
  assert.equal(news.readAfter(0)[0].publishedAt, item.publishedAt);
  assert.equal(news.readAfter(0)[0].articleUrl, item.articleUrl);
});
