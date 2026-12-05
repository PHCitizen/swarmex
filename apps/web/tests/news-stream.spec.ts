import { expect, test } from "@playwright/test";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { Game } from "../src/game/game";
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

test("a streamed item reaches the composed game and starts its news delivery", () => {
  const feed = new SyntheticEventFeed();
  const game = new Game();
  const disconnect = game.connect(feed);
  feed.start();
  const stop = startNewsStream(feed, { EventSource: FakeEventSource });
  FakeEventSource.last.emit(
    JSON.stringify({
      type: "news:item",
      sourceUrl: "https://bbc/rss",
      sourceDisplayName: "BBC News",
      identity: "integration-1",
      title: "Merged news reaches the game",
      cursor: 1,
    }),
  );
  expect(game.news.snapshot.outlets).toHaveLength(1);
  expect(game.news.snapshot.outlets[0].displayName).toBe("BBC News");
  expect(game.news.snapshot.vehicles).toHaveLength(1);
  for (let i = 0; i < 100 && !game.news.delivered; i++) game.advance(100);
  expect(game.news.delivered).toMatchObject({
    displayName: "BBC News",
    title: "Merged news reaches the game",
  });
  stop();
  disconnect();
  feed.stop();
});
