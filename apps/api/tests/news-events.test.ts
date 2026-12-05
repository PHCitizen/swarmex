import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Events } from "@swarmex/events";
import { AppEvent } from "../src/app-event";
import { createNews } from "../src/news";

function rss(items: string): string {
  return `<rss version="2.0"><channel>
    <title>Publisher</title><link>https://example.com</link><description>Fixture</description>
    ${items}
  </channel></rss>`;
}

test(
  "newly committed News Items dispatch one structured event each, and duplicates dispatch none",
  { timeout: 5_000 },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "swarmex-news-events-"));
    // Each poll receives the next body; later polls get an empty feed.
    const fixtures = [
      rss(`
      <item><guid>a</guid><title>First report</title></item>
      <item><guid>b</guid><title>Second report</title></item>
    `),
      // Only duplicates: the edited title must not produce another delivery.
      rss(`
      <item><guid>a</guid><title>First report, edited</title></item>
      <item><guid>b</guid><title>Second report</title></item>
    `),
      rss(`<item><guid>c</guid><title>Third report</title></item>`),
    ];
    let poll = 0;
    const server = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/rss+xml" });
      response.end(fixtures[poll++] ?? rss(""));
    });
    let news: ReturnType<typeof createNews> | undefined;
    t.after(async () => {
      await news?.stop();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await rm(directory, { recursive: true, force: true });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const sourceUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/rss`;

    const events = new AppEvent();
    news = createNews({
      databasePath: join(directory, "news.sqlite"),
      sources: [
        { url: sourceUrl, displayName: "Event Wire", pollIntervalMs: 5 },
      ],
      events,
    });
    const received: Extract<Events, { type: "news:item" }>[] = [];
    const third = new Promise<void>((resolve) => {
      const unsubscribe = events.addEventListener("news:item", (event) => {
        received.push(event);
        if (received.length === 3) resolve();
      });
      t.after(unsubscribe);
    });

    news.start();
    await third;
    // Several more empty polls must stay silent, so duplicates never deliver.
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(received.length, 3);
    // Ignored duplicate inserts still advance SQLite's AUTOINCREMENT, so
    // cursors can have gaps; only their order is guaranteed.
    assert.deepEqual(
      received.map(
        ({ type, sourceUrl, sourceDisplayName, identity, title }) => ({
          type,
          sourceUrl,
          sourceDisplayName,
          identity,
          title,
        }),
      ),
      [
        {
          type: "news:item",
          sourceUrl,
          sourceDisplayName: "Event Wire",
          identity: "a",
          title: "First report",
        },
        {
          type: "news:item",
          sourceUrl,
          sourceDisplayName: "Event Wire",
          identity: "b",
          title: "Second report",
        },
        {
          type: "news:item",
          sourceUrl,
          sourceDisplayName: "Event Wire",
          identity: "c",
          title: "Third report",
        },
      ],
    );
    const cursors = received.map((event) => event.cursor);
    assert.ok(
      cursors.every(
        (cursor, index) => index === 0 || cursor > cursors[index - 1],
      ),
    );
    await news.stop();
  },
);
