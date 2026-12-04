import assert from "node:assert/strict";
import { on, once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { AppEvent } from "../src/app-event";
import { createNews, type NewsItem } from "../src/news";

test(
  "Atom News Items use entry IDs or article URLs and share committed wake-ups, cursors, and persistent deduplication",
  { timeout: 5_000 },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "swarmex-news-atom-"));
    const fixture = await readFile(
      new URL("./fixtures/first-atom-poll.xml", import.meta.url),
      "utf8",
    );
    const server = createServer();
    const requests = on(server, "request");
    let news: ReturnType<typeof createNews> | undefined;
    t.after(async () => {
      await news?.stop();
      await requests.return?.();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await rm(directory, { recursive: true, force: true });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    async function nextPoll(): Promise<ServerResponse> {
      const { value } = await requests.next();
      assert.ok(value, "Atom fixture closed before the next poll");
      return value[1];
    }

    const events = new AppEvent();
    const options = {
      databasePath: join(directory, "news.sqlite"),
      sources: [
        {
          url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/atom`,
          displayName: "Local Atom Observatory",
          pollIntervalMs: 5,
        },
      ],
      events,
    };
    news = createNews(options);
    let cursor = news.currentCursor();
    const payloads: unknown[] = [];
    const batches: NewsItem[][] = [];
    t.after(
      events.addEventListener("news:added", (event) => {
        payloads.push(event);
        const items = news?.readAfter(cursor) ?? [];
        batches.push(items);
        cursor = items.at(-1)?.cursor ?? cursor;
      }),
    );
    news.start();
    const firstPoll = await nextPoll();
    firstPoll.writeHead(200, { "content-type": "application/atom+xml" });
    firstPoll.end(fixture);
    // A subsequent request establishes that ingestion of the preceding response finished.
    const duplicatePoll = await nextPoll();
    const stored = news.readAfter(0);
    assert.deepEqual(payloads, [{ type: "news:added" }]);
    assert.deepEqual(batches, [stored]);
    assert.deepEqual(
      stored.map(({ title, sourceDisplayName }) => ({
        title,
        sourceDisplayName,
      })),
      [
        { title: "Orbit & stars", sourceDisplayName: "Local Atom Observatory" },
        {
          title: "Article URL fallback",
          sourceDisplayName: "Local Atom Observatory",
        },
        {
          title: "Older report without a link",
          sourceDisplayName: "Local Atom Observatory",
        },
        {
          title: "Distinct Atom ID sharing an article URL",
          sourceDisplayName: "Local Atom Observatory",
        },
      ],
    );
    assert.ok(stored[0].cursor > 0);
    assert.deepEqual(news.readAfter(stored[0].cursor), stored.slice(1));
    assert.equal(cursor, news.currentCursor());
    assert.deepEqual(news.readAfter(cursor), []);

    duplicatePoll.end(fixture);
    await nextPoll();
    assert.deepEqual(news.readAfter(0), stored);
    assert.deepEqual(payloads, [{ type: "news:added" }]);
    await news.stop();

    news = createNews(options);
    assert.deepEqual(news.readAfter(0), stored);
    assert.equal(news.currentCursor(), cursor);
    news.start();
    (await nextPoll()).end(fixture);
    await nextPoll();
    assert.deepEqual(news.readAfter(0), stored);
    assert.deepEqual(news.readAfter(cursor), []);
    assert.deepEqual(payloads, [{ type: "news:added" }]);
    await news.stop();
  },
);
