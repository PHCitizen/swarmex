import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type TestContext, test } from "node:test";
import { startApiHost } from "../src/api-host";
import { createNews } from "../src/news";

const draft = {
  sourceDisplayName: "Example Wire",
  sourceUrl: "https://example.com/news",
  title: "A market report",
};

async function startHost(t: TestContext, enabled: boolean) {
  const directory = await mkdtemp(join(tmpdir(), "swarmex-manual-news-"));
  const databasePath = join(directory, "news.sqlite");
  const log: string[] = [];
  const config = {
    databasePath,
    sources: enabled
      ? []
      : [{ url: draft.sourceUrl, displayName: "Wire", pollIntervalMs: 60_000 }],
    ...(enabled && { manualTestIngestion: true }),
  };
  let host: Awaited<ReturnType<typeof startApiHost>> | undefined;
  let news: ReturnType<typeof createNews> | undefined;
  t.after(async () => {
    await news?.stop();
    await host?.stop();
    await rm(directory, { recursive: true, force: true });
  });
  host = await startApiHost({
    config: { allowedHosts: [], news: config },
    hostname: "127.0.0.1",
    port: 0,
    logger: {
      log: (message: string) => log.push(message),
      error: console.error,
    },
  });
  const { url } = host;
  news = createNews({
    databasePath,
    sources: [],
    events: { dispatchEvent() {} },
  });
  return {
    log,
    news,
    url,
    post: (body: unknown, headers: Record<string, string> = {}) =>
      fetch(`${url}/api/news/manual`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Swarmex-Manual-News": "1",
          ...headers,
        },
        body: JSON.stringify(body),
      }),
  };
}

test(
  "manual sends wake the News logger and stream each committed item, including deliberate resends",
  { timeout: 5_000 },
  async (t) => {
    const { log, news, url, post } = await startHost(t, true);
    const controller = new AbortController();
    t.after(() => controller.abort());
    const stream = await fetch(`${url}/api/news/events`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4_000)]),
    });
    assert.ok(stream.body);
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    async function nextItem() {
      for (;;) {
        const end = pending.indexOf("\n\n");
        if (end !== -1) {
          const frame = pending.slice(0, end);
          pending = pending.slice(end + 2);
          if (frame.startsWith("data: ")) return JSON.parse(frame.slice(6));
        } else {
          const chunk = await reader.read();
          assert.equal(chunk.done, false);
          pending += chunk.value;
        }
      }
    }

    for (const invalid of [
      { ...draft, sourceDisplayName: " " },
      { ...draft, title: " " },
      { ...draft, sourceUrl: "file:///news" },
      { ...draft, sourceUrl: "https://user@example.com/news" },
      { ...draft, sourceUrl: "https://example.com/news#latest" },
      { ...draft, verificationStatus: "CONFIRMED" },
      { ...draft, cursor: 99 },
      { ...draft, identity: "client-choice" },
    ]) {
      assert.equal((await post(invalid)).status, 400);
    }
    assert.equal(
      (await post(draft, { "Sec-Fetch-Site": "cross-site" })).status,
      403,
    );
    assert.deepEqual(news.readAfter(0), []);
    assert.deepEqual(log, []);

    const first = await post(draft);
    assert.equal(first.status, 201);
    const firstEvent = await nextItem();
    const [stored] = news.readAfter(0);
    assert.deepEqual(
      { ...stored },
      { ...draft, identity: firstEvent.identity, cursor: 1 },
    );
    assert.deepEqual(firstEvent, { type: "news:item", ...stored });
    assert.deepEqual(log, ["[News] Example Wire: A market report"]);

    const second = await post(draft);
    assert.equal(second.status, 201);
    const secondEvent = await nextItem();
    assert.notEqual(secondEvent.identity, firstEvent.identity);
    assert.deepEqual(secondEvent, {
      type: "news:item",
      ...draft,
      identity: secondEvent.identity,
      cursor: 2,
    });
    assert.deepEqual(
      news.readAfter(1).map((item) => ({ ...item })),
      [{ ...draft, identity: secondEvent.identity, cursor: 2 }],
    );
    assert.deepEqual(log, [
      "[News] Example Wire: A market report",
      "[News] Example Wire: A market report",
    ]);
  },
);

test("an ordinary News host does not accept manual submissions", async (t) => {
  const { log, news, post } = await startHost(t, false);
  assert.equal((await post(draft)).status, 404);
  assert.deepEqual(news.readAfter(0), []);
  assert.deepEqual(log, []);
});
