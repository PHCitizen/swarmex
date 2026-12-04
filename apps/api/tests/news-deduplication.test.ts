import assert from "node:assert/strict";
import { on, once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { AppEvent } from "../src/app-event";
import { createNews, type NewsItem } from "../src/news";

function rss(items: string): string {
  return `<rss version="2.0"><channel>
    <title>Publisher</title><link>https://example.com</link><description>Fixture</description>
    ${items}
  </channel></rss>`;
}

async function createRssFixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "swarmex-news-dedup-"));
  const server = createServer();
  const requests = on(server, "request");
  const modules: ReturnType<typeof createNews>[] = [];
  const events = new AppEvent();
  t.after(async () => {
    await Promise.all(modules.map((news) => news.stop()));
    await requests.return?.();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/rss`;
  return {
    events,
    url,
    open(sourceUrl = url) {
      const news = createNews({
        databasePath: join(directory, "news.sqlite"),
        sources: [
          {
            url: sourceUrl,
            displayName: "Fixture Wire",
            pollIntervalMs: 5,
          },
        ],
        events,
      });
      modules.push(news);
      return news;
    },
    async nextPoll(): Promise<ServerResponse> {
      const { value } = await requests.next();
      assert.ok(value, "RSS fixture closed before the next poll");
      return value[1];
    },
  };
}

test(
  "RSS identity prefers GUID, falls back to URL, and skips missing identities without dropping valid News Items",
  { timeout: 5_000 },
  async (t) => {
    const fixture = await createRssFixture(t);
    const news = fixture.open();
    let wakeups = 0;
    t.after(
      fixture.events.addEventListener("news:added", () => {
        wakeups += 1;
      }),
    );
    news.start();
    (await fixture.nextPoll()).end(
      rss(`
      <item><guid isPermaLink="false">first</guid><link>https://example.com/shared</link><title>GUID original</title></item>
      <item><guid>first</guid><link>https://example.com/changed</link><title>GUID edited</title></item>
      <item><guid isPermaLink="false"/><link>https://example.com/url-only</link><title>URL fallback</title></item>
      <item><guid isPermaLink="false"/><title>No identity</title></item>
      <item><title>Also no identity</title></item>
      <item><guid>second</guid><link>https://example.com/shared</link><title>Distinct GUID sharing a URL</title></item>
    `),
    );
    // The next request proves the previous poll finished, without waiting on a timer.
    await fixture.nextPoll();
    assert.deepEqual(
      news
        .readAfter(0)
        .map(({ title, sourceDisplayName }) => ({ title, sourceDisplayName })),
      [
        { title: "GUID original", sourceDisplayName: "Fixture Wire" },
        { title: "URL fallback", sourceDisplayName: "Fixture Wire" },
        {
          title: "Distinct GUID sharing a URL",
          sourceDisplayName: "Fixture Wire",
        },
      ],
    );
    assert.equal(wakeups, 1);
    await news.stop();
  },
);

test(
  "duplicate-only and empty polls stay silent, while an older unseen News Item follows the insertion cursor",
  { timeout: 5_000 },
  async (t) => {
    const fixture = await createRssFixture(t);
    const news = fixture.open();
    const batches: NewsItem[][] = [];
    let cursor = news.currentCursor();
    t.after(
      fixture.events.addEventListener("news:added", () => {
        const items = news.readAfter(cursor);
        batches.push(items);
        cursor = items[items.length - 1].cursor;
      }),
    );
    news.start();
    (await fixture.nextPoll()).end(
      rss(`
      <item><guid>morning</guid><title>Morning report</title><pubDate>Mon, 02 Jan 2023 08:00:00 GMT</pubDate></item>
      <item><link>https://example.com/url-report</link><title>URL report</title></item>
    `),
    );
    const duplicatePoll = await fixture.nextPoll();
    const original = news.readAfter(0);
    const originalCursor = news.currentCursor();
    assert.deepEqual(
      original.map(({ title }) => title),
      ["Morning report", "URL report"],
    );
    assert.equal(batches.length, 1);

    const duplicates = `
      <item><guid>morning</guid><title>Morning report, edited</title></item>
      <item><link>https://example.com/url-report</link><title>URL report, edited</title></item>
      <item><guid>morning</guid><title>Repeated in the same poll</title></item>
    `;
    duplicatePoll.end(rss(duplicates));
    const emptyPoll = await fixture.nextPoll();
    assert.deepEqual(news.readAfter(0), original);
    assert.equal(news.currentCursor(), originalCursor);
    assert.equal(batches.length, 1);

    emptyPoll.end(rss(""));
    const olderPoll = await fixture.nextPoll();
    assert.deepEqual(news.readAfter(originalCursor), []);
    assert.equal(news.currentCursor(), originalCursor);
    assert.equal(batches.length, 1);

    olderPoll.end(
      rss(`${duplicates}
      <item><guid>archive</guid><title>Archive discovery</title><pubDate>Sat, 01 Jan 2000 08:00:00 GMT</pubDate></item>
    `),
    );
    await fixture.nextPoll();
    assert.deepEqual(
      batches.map((items) =>
        items.map(({ title, sourceDisplayName }) => ({
          title,
          sourceDisplayName,
        })),
      ),
      [
        [
          { title: "Morning report", sourceDisplayName: "Fixture Wire" },
          { title: "URL report", sourceDisplayName: "Fixture Wire" },
        ],
        [{ title: "Archive discovery", sourceDisplayName: "Fixture Wire" }],
      ],
    );
    assert.deepEqual(news.readAfter(originalCursor), batches[1]);
    assert.ok(batches[1][0].cursor > originalCursor);
    assert.equal(cursor, news.currentCursor());
    await news.stop();
  },
);

test(
  "reopening SQLite preserves GUID and URL identities without replaying or rewriting News Items",
  { timeout: 5_000 },
  async (t) => {
    const fixture = await createRssFixture(t);
    let wakeups = 0;
    t.after(
      fixture.events.addEventListener("news:added", () => {
        wakeups += 1;
      }),
    );
    const initialFeed = rss(`
      <item><guid>durable</guid><link>https://example.com/durable</link><title>Durable GUID</title></item>
      <item><link>https://example.com/fallback</link><title>Durable URL</title></item>
    `);
    const first = fixture.open();
    first.start();
    (await fixture.nextPoll()).end(initialFeed);
    await fixture.nextPoll();
    const stored = first.readAfter(0);
    const cursor = first.currentCursor();
    assert.deepEqual(
      stored.map(({ title }) => title),
      ["Durable GUID", "Durable URL"],
    );
    assert.equal(wakeups, 1);
    await first.stop();

    const reopened = fixture.open();
    assert.deepEqual(reopened.readAfter(0), stored);
    assert.equal(reopened.currentCursor(), cursor);
    reopened.start();
    (await fixture.nextPoll()).end(initialFeed);
    const editedPoll = await fixture.nextPoll();
    assert.deepEqual(reopened.readAfter(cursor), []);
    assert.deepEqual(reopened.readAfter(0), stored);
    assert.equal(wakeups, 1);

    const edited = `
      <item><guid>durable</guid><link>https://example.com/changed</link><title>GUID edited after restart</title></item>
      <item><link>https://example.com/fallback</link><title>URL edited after restart</title></item>
    `;
    editedPoll.end(rss(edited));
    const newPoll = await fixture.nextPoll();
    assert.deepEqual(reopened.readAfter(0), stored);
    assert.equal(reopened.currentCursor(), cursor);
    assert.equal(wakeups, 1);

    newPoll.end(
      rss(`${edited}
      <item><guid>new-after-restart</guid><title>Earlier publication found after restart</title><pubDate>Sat, 01 Jan 2000 08:00:00 GMT</pubDate></item>
    `),
    );
    await fixture.nextPoll();
    const added = reopened.readAfter(cursor);
    assert.deepEqual(
      added.map(({ title, sourceDisplayName }) => ({
        title,
        sourceDisplayName,
      })),
      [
        {
          title: "Earlier publication found after restart",
          sourceDisplayName: "Fixture Wire",
        },
      ],
    );
    assert.ok(added[0].cursor > cursor);
    assert.deepEqual(reopened.readAfter(0).slice(0, 2), stored);
    assert.equal(wakeups, 2);
    await reopened.stop();
  },
);

test(
  "different News Sources can store the same GUID and article URL in one SQLite file",
  { timeout: 5_000 },
  async (t) => {
    const fixture = await createRssFixture(t);
    const feed = rss(`
      <item><guid>shared</guid><title>Shared GUID story</title></item>
      <item><link>https://example.com/shared</link><title>Shared URL story</title></item>
    `);
    let wakeups = 0;
    t.after(
      fixture.events.addEventListener("news:added", () => {
        wakeups += 1;
      }),
    );
    const first = fixture.open();
    first.start();
    (await fixture.nextPoll()).end(feed);
    await fixture.nextPoll();
    const cursor = first.currentCursor();
    await first.stop();

    const second = fixture.open(`${fixture.url}?source=another`);
    second.start();
    (await fixture.nextPoll()).end(feed);
    await fixture.nextPoll();
    assert.deepEqual(
      second.readAfter(cursor).map(({ title }) => title),
      ["Shared GUID story", "Shared URL story"],
    );
    assert.deepEqual(
      second.readAfter(0).map(({ title }) => title),
      [
        "Shared GUID story",
        "Shared URL story",
        "Shared GUID story",
        "Shared URL story",
      ],
    );
    assert.equal(wakeups, 2);
    await second.stop();
  },
);
