import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { AppEvent } from "../src/app-event";
import { createNews } from "../src/news";

test(
  "a subscriber reads committed RSS News Items on wake-up using its own cursor",
  { timeout: 5_000 },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "swarmex-news-"));
    const databasePath = join(directory, "news.sqlite");
    const fixture = await readFile(
      new URL("./fixtures/first-poll.xml", import.meta.url),
      "utf8",
    );
    let requests = 0;
    let stopNews = async () => {};
    const server = createServer((_request, response) => {
      requests += 1;
      response.writeHead(200, { "content-type": "application/rss+xml" });
      response.end(fixture);
    });
    t.after(async () => {
      await stopNews();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await rm(directory, { recursive: true, force: true });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const events = new AppEvent();
    const news = createNews({
      databasePath,
      sources: [
        {
          url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/rss`,
          displayName: "Local Observatory",
          pollIntervalMs: 60_000,
        },
      ],
      events,
    });
    stopNews = () => news.stop();
    assert.ok((await stat(databasePath)).isFile());
    const initialCursor = news.currentCursor();
    assert.equal(initialCursor, 0);
    assert.deepEqual(news.readAfter(initialCursor), []);
    // Creation has yielded to I/O without polling; subscription still precedes start.
    assert.equal(requests, 0);

    let wakeups = 0;
    const committed = new Promise<ReturnType<typeof news.readAfter>>(
      (resolve) => {
        const unsubscribe = events.addEventListener("news:added", (event) => {
          wakeups += 1;
          assert.deepEqual(event, { type: "news:added" });
          resolve(news.readAfter(initialCursor));
        });
        t.after(unsubscribe);
      },
    );
    news.start();
    const items = await committed;
    assert.equal(requests, 1);
    assert.equal(wakeups, 1);
    assert.deepEqual(
      items.map(({ title, sourceDisplayName }) => ({
        title,
        sourceDisplayName,
      })),
      [
        { title: "Morning & stars", sourceDisplayName: "Local Observatory" },
        { title: "An older discovery", sourceDisplayName: "Local Observatory" },
        { title: "Evening report", sourceDisplayName: "Local Observatory" },
      ],
    );
    assert.ok(items[0].cursor > initialCursor);
    assert.ok(items[1].cursor > items[0].cursor);
    assert.ok(items[2].cursor > items[1].cursor);
    assert.deepEqual(news.readAfter(items[0].cursor), items.slice(1));
    assert.deepEqual(news.readAfter(items[1].cursor), items.slice(2));
    assert.deepEqual(news.readAfter(items[2].cursor), []);
    assert.equal(news.currentCursor(), items[2].cursor);
    await news.stop();
  },
);
