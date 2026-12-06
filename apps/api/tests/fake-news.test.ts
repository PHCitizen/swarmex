import assert from "node:assert/strict";
import { test } from "node:test";
import type { Events } from "@swarmex/events";
import { startApiHost } from "../src/api-host";
import { AppEvent } from "../src/app-event";
import { startFakeNews } from "../src/news/fake-news";

test("fake news emits one News Item per interval and stops on cleanup", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const draws = [0, 0, 0.99, 0.99];
  t.mock.method(Math, "random", () => draws.shift() ?? 0);
  const events = new AppEvent();
  const received: Extract<Events, { type: "news:item" }>[] = [];
  t.after(events.addEventListener("news:item", (item) => received.push(item)));
  const stop = startFakeNews(
    { news_id: ["Lantern Wire", "Moonberry Post"], new_item_ms: 100 },
    events,
  );
  t.after(stop);

  t.mock.timers.tick(99);
  assert.equal(received.length, 0);
  t.mock.timers.tick(1);
  assert.equal(received.length, 1);
  t.mock.timers.tick(100);
  assert.deepEqual(
    received.map(({ sourceDisplayName, cursor }) => [
      sourceDisplayName,
      cursor,
    ]),
    [
      ["Lantern Wire", 1],
      ["Moonberry Post", 2],
    ],
  );
  assert.ok(received.every(({ title }) => title.startsWith("[Fake] ")));
  assert.notEqual(received[0].title, received[1].title);
  assert.notEqual(received[0].identity, received[1].identity);
  assert.notEqual(received[0].sourceUrl, received[1].sourceUrl);

  stop();
  t.mock.timers.tick(100);
  assert.equal(received.length, 2);
});

test("the API streams fake News Items without real News ingestion", async (t) => {
  const api = await startApiHost({
    config: {
      allowedHosts: [],
      fakeNews: { news_id: ["Lantern Wire"], new_item_ms: 25 },
    },
    port: 0,
    hostname: "127.0.0.1",
  });
  t.after(api.stop);
  const controller = new AbortController();
  try {
    const response = await fetch(`${api.url}/api/news/events`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3_000)]),
    });
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("content-type") ?? "",
      /^text\/event-stream/,
    );
    assert.ok(response.body);
    let buffer = "";
    let frame: string | undefined;
    for await (const chunk of response.body.pipeThrough(
      new TextDecoderStream(),
    )) {
      buffer += chunk;
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      frame = frames.find((entry) => entry.startsWith("data: "));
      if (frame) break;
    }
    assert.ok(frame);
    const item = JSON.parse(frame.slice("data: ".length));
    assert.equal(item.type, "news:item");
    assert.equal(item.sourceDisplayName, "Lantern Wire");
    assert.match(item.title, /^\[Fake\] /);
  } finally {
    controller.abort();
  }
});

test("the API rejects an empty fake news provider list or invalid interval", async () => {
  for (const fakeNews of [
    { news_id: [], new_item_ms: 100 },
    { news_id: ["Lantern Wire"], new_item_ms: 0 },
  ]) {
    await assert.rejects(
      startApiHost({
        config: { allowedHosts: [], fakeNews },
        port: 0,
        hostname: "127.0.0.1",
      }),
      /Invalid API config at \/fakeNews/,
    );
  }
});
