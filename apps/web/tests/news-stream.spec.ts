import { expect, test } from "@playwright/test";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { startNewsStream } from "../src/game/news/news-stream";

class FakeEventSource {
  static last: FakeEventSource;
  readonly listeners = new Map<string, (event: MessageEvent) => void>();
  closed = false;
  readonly url: string;

  constructor(url: string) {
    this.url = url;
    FakeEventSource.last = this;
  }

  addEventListener(
    type: string,
    listener: (event: MessageEvent) => void,
  ): void {
    this.listeners.set(type, listener);
  }

  close(): void {
    this.closed = true;
  }

  emit(data: string): void {
    this.listeners.get("message")?.({ data } as MessageEvent);
  }
}

test("the live stream forwards valid news:item frames and ignores the rest", () => {
  const feed = new SyntheticEventFeed();
  feed.start();
  const received: string[] = [];
  feed.addEventListener("news:item", (event) =>
    received.push(`${event.sourceDisplayName}: ${event.title}`),
  );

  const stop = startNewsStream(feed, { EventSource: FakeEventSource });
  const source = FakeEventSource.last;
  source.emit(
    JSON.stringify({
      type: "news:item",
      sourceUrl: "https://bbc/rss",
      sourceDisplayName: "BBC News",
      identity: "1",
      title: "Hello",
      cursor: 1,
    }),
  );
  source.emit("not json");
  source.emit(
    JSON.stringify({
      type: "news:item",
      sourceUrl: "",
      sourceDisplayName: "Broken",
      identity: "2",
      title: "Invalid",
      cursor: 2,
    }),
  );
  source.emit(JSON.stringify({ type: "news:added" }));

  expect(received).toEqual(["BBC News: Hello"]);
  expect(source.url).toBe("/api/news/events");

  stop();
  expect(source.closed).toBe(true);
});
