import assert from "node:assert/strict";
import { on, once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { AppEvent } from "../src/app-event";
import { createNews } from "../src/news";

const intervalMs = 120;

function completion<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function rss(title: string): string {
  return `<rss version="2.0"><channel>
    <title>Publisher</title><link>https://example.com</link><description>Fixture</description>
    <item><guid>report</guid><title>${title}</title></item>
  </channel></rss>`;
}

async function createFeedFixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "swarmex-news-lifecycle-"));
  const polls: { response: ServerResponse; receivedAt: number }[] = [];
  const server = createServer((_request, response) => {
    polls.push({ response, receivedAt: performance.now() });
  });
  const requests = on(server, "request");
  const events = new AppEvent();
  const modules: ReturnType<typeof createNews>[] = [];
  t.after(async () => {
    await Promise.all(modules.map((news) => news.stop()));
    await requests.return?.();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    polls,
    events,
    open() {
      const news = createNews({
        databasePath: join(directory, "news.sqlite"),
        sources: [
          {
            url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/rss`,
            displayName: "Lifecycle Wire",
            pollIntervalMs: intervalMs,
          },
        ],
        events,
      });
      modules.push(news);
      return news;
    },
    async nextPoll() {
      const { value } = await requests.next();
      assert.ok(value, "Feed fixture closed before the next poll");
      const poll = polls.find(({ response }) => response === value[1]);
      assert.ok(poll);
      return poll;
    },
  };
}

test(
  "a failed poll releases its response, logs the failure, and retries after the interval",
  { timeout: 5_000 },
  async (t) => {
    const fixture = await createFeedFixture(t);
    const news = fixture.open();
    const failed = completion<number>();
    const errors: unknown[][] = [];
    t.mock.method(console, "error", (...args: unknown[]) => {
      errors.push(args);
      failed.resolve(performance.now());
    });
    const added = completion<ReturnType<typeof news.readAfter>>();
    let wakeups = 0;
    t.after(
      fixture.events.addEventListener("news:added", () => {
        wakeups += 1;
        added.resolve(news.readAfter(0));
      }),
    );
    news.start();
    const first = await fixture.nextPoll();
    first.response.writeHead(503);
    first.response.write("Service unavailable; the error body remains open");
    const failedAt = await failed.promise;
    // A failed response must not leave a streaming body or connection behind.
    if (!first.response.destroyed) {
      await once(first.response, "close", { signal: AbortSignal.timeout(500) });
    }
    assert.equal(errors[0][0], "Could not poll News Source Lifecycle Wire.");
    assert.match(String(errors[0][1]), /HTTP 503/);
    assert.deepEqual(news.readAfter(0), []);
    assert.equal(wakeups, 0);

    const retry = await fixture.nextPoll();
    // Allow a few milliseconds for timer resolution, not a shortened retry interval.
    assert.ok(retry.receivedAt - failedAt >= intervalMs - 5);
    retry.response.end(rss("Recovered report"));
    const items = await added.promise;
    assert.deepEqual(
      items.map(({ title, sourceDisplayName }) => ({
        title,
        sourceDisplayName,
      })),
      [{ title: "Recovered report", sourceDisplayName: "Lifecycle Wire" }],
    );
    assert.equal(wakeups, 1);
    assert.equal(errors.length, 1);
    await news.stop();
  },
);

test(
  "a slow response never overlaps a poll and the next interval starts after completion",
  { timeout: 5_000 },
  async (t) => {
    const fixture = await createFeedFixture(t);
    const news = fixture.open();
    const committed = completion<number>();
    t.after(
      fixture.events.addEventListener("news:added", () => {
        committed.resolve(performance.now());
      }),
    );
    news.start();
    const first = await fixture.nextPoll();
    const content = rss("Slow report");
    const split = content.indexOf("<item>");
    first.response.writeHead(200, { "content-type": "application/rss+xml" });
    first.response.write(content.slice(0, split));

    // Hold the response open across several configured polling intervals.
    await wait(intervalMs * 3);
    assert.equal(fixture.polls.length, 1);
    assert.deepEqual(news.readAfter(0), []);
    first.response.end(content.slice(split));
    const completedAt = await committed.promise;
    const next = await fixture.nextPoll();
    assert.ok(next.receivedAt - completedAt >= intervalMs - 5);
    assert.equal(fixture.polls.length, 2);
    assert.deepEqual(
      news
        .readAfter(0)
        .map(({ title, sourceDisplayName }) => ({ title, sourceDisplayName })),
      [{ title: "Slow report", sourceDisplayName: "Lifecycle Wire" }],
    );
    await news.stop();
  },
);

test(
  "stopping during the polling wait cancels future attempts and preserves committed News Items",
  { timeout: 5_000 },
  async (t) => {
    const fixture = await createFeedFixture(t);
    const news = fixture.open();
    const committed = completion<ReturnType<typeof news.readAfter>>();
    let wakeups = 0;
    t.after(
      fixture.events.addEventListener("news:added", () => {
        wakeups += 1;
        committed.resolve(news.readAfter(0));
      }),
    );
    news.start();
    (await fixture.nextPoll()).response.end(rss("Committed before shutdown"));
    const stored = await committed.promise;
    await Promise.all([news.stop(), news.stop()]);
    assert.throws(() => news.start(), /stopped News module/);

    const reopened = fixture.open();
    await wait(intervalMs * 2);
    assert.equal(fixture.polls.length, 1);
    assert.equal(wakeups, 1);
    assert.deepEqual(reopened.readAfter(0), stored);
    assert.deepEqual(
      stored.map(({ title, sourceDisplayName }) => ({
        title,
        sourceDisplayName,
      })),
      [
        {
          title: "Committed before shutdown",
          sourceDisplayName: "Lifecycle Wire",
        },
      ],
    );
  },
);

for (const phase of ["before headers", "during the response body"] as const) {
  test(
    `stopping ${phase} aborts the request without late polls, writes, or wake-ups`,
    { timeout: 5_000 },
    async (t) => {
      const fixture = await createFeedFixture(t);
      const news = fixture.open();
      const errors: unknown[][] = [];
      t.mock.method(console, "error", (...args: unknown[]) => {
        errors.push(args);
      });
      let wakeups = 0;
      t.after(
        fixture.events.addEventListener("news:added", () => {
          wakeups += 1;
        }),
      );
      news.start();
      const { response } = await fixture.nextPoll();
      const content = rss("Late report must not be stored");
      const split =
        phase === "before headers" ? 0 : content.indexOf("</channel>");
      if (split > 0) {
        response.writeHead(200, { "content-type": "application/rss+xml" });
        await new Promise<void>((resolve) =>
          response.write(content.slice(0, split), () => resolve()),
        );
      }

      await news.stop();
      if (!response.destroyed) {
        await once(response, "close", { signal: AbortSignal.timeout(500) });
      }
      // Even if the upstream tries to finish later, the stopped module cannot save.
      response.end(content.slice(split));
      const reopened = fixture.open();
      await wait(intervalMs * 2);
      assert.equal(fixture.polls.length, 1);
      assert.deepEqual(reopened.readAfter(0), []);
      assert.equal(reopened.currentCursor(), 0);
      assert.equal(wakeups, 0);
      assert.deepEqual(errors, []);
    },
  );
}
