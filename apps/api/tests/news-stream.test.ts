import assert from "node:assert/strict";
import { test } from "node:test";
import { AppEvent } from "../src/app-event";
import { createNewsStream } from "../src/news/stream";

test("the news stream forwards news:item events as server-sent data frames", async () => {
  const events = new AppEvent();
  const controller = new AbortController();
  const response = createNewsStream(events, controller.signal);
  assert.equal(response.headers.get("content-type"), "text/event-stream");
  assert.ok(response.body);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();

  assert.equal((await reader.read()).value, ": connected\n\n");

  const payload = {
    type: "news:item" as const,
    sourceUrl: "https://example.com/rss",
    sourceDisplayName: "BBC News",
    identity: "article-1",
    title: "A headline",
    cursor: 1,
  };
  events.dispatchEvent(payload);

  const frame = await reader.read();
  assert.equal(frame.done, false);
  assert.match(frame.value ?? "", /^data: .*\n\n$/);
  assert.deepEqual(
    JSON.parse((frame.value ?? "").slice("data: ".length).trim()),
    payload,
  );

  controller.abort();
  await reader.cancel().catch(() => {});
});
