import { expect, test } from "@playwright/test";
import { buildEvent, eventControls } from "../src/debugger/event-controls";
import {
  type LogEntry,
  observeEvents,
  prependEvent,
} from "../src/debugger/event-log";
import { buildFakeNewsEvent } from "../src/debugger/fake-news";
import { councilChairs } from "../src/game/building/building";
import { SyntheticEventFeed } from "../src/game/events/event-feed";
import { Game } from "../src/game/game";

const [council, speak, move] = eventControls;

test("debugger controls produce targeted events from valid inputs", () => {
  expect(buildEvent(council, {})).toBeNull();
  expect(
    buildEvent(council, { headlines: "ETF approved (CoinDesk): Flows rise." }),
  ).toEqual({
    type: "council:start",
    headlines: "ETF approved (CoinDesk): Flows rise.",
  });
  expect(buildEvent(speak, { agentId: "orin", text: "Ledger next." })).toEqual({
    type: "character:speak",
    agentId: "orin",
    text: "Ledger next.",
  });
  expect(buildEvent(speak, { agentId: "orin", text: "  " })).toBeNull();
  expect(buildEvent(speak, { agentId: "missing", text: "Hello" })).toBeNull();

  const draft = { agentId: "sable", x: "49", y: "79", sitOnArrival: "true" };
  expect(buildEvent(move, draft)).toEqual({
    type: "character:move",
    moveId: expect.any(String),
    agentId: "sable",
    x: 49,
    y: 79,
    sitOnArrival: true,
  });
  for (const x of ["", "-1", "49.5", "400"]) {
    expect(buildEvent(move, { ...draft, x })).toBeNull();
  }
  expect(buildEvent(move, { ...draft, y: "284" })).toBeNull();
});

test("the log records delivered manual events and the council's follow-up moves", () => {
  const feed = new SyntheticEventFeed();
  let log: readonly LogEntry[] = [];
  const stop = observeEvents(feed, (entry) => {
    log = prependEvent(log, entry);
  });
  const disconnect = new Game().connect(feed);

  const councilCue = {
    type: "council:start",
    headlines: "ETF approved (CoinDesk): Flows rise.",
  } as const;

  try {
    expect(feed.dispatchEvent(councilCue)).toBe(false);
    expect(log).toEqual([]);

    feed.start();
    const manual = {
      type: "character:move",
      moveId: "manual-move",
      agentId: "mira",
      x: 300,
      y: 110,
    } as const;
    feed.dispatchEvent(manual);
    feed.dispatchEvent(councilCue);

    expect(log.map(({ event }) => event)).toEqual([
      expect.objectContaining({
        type: "character:move",
        moveId: expect.any(String),
        agentId: "ward",
        ...councilChairs.Ward,
        sitOnArrival: true,
      }),
      expect.objectContaining({
        type: "character:move",
        moveId: expect.any(String),
        agentId: "tess",
        x: 87,
        y: 47,
        sitOnArrival: true,
      }),
      expect.objectContaining({
        type: "character:move",
        moveId: expect.any(String),
        agentId: "sable",
        x: 87,
        y: 112,
        sitOnArrival: true,
      }),
      expect.objectContaining({
        type: "character:move",
        moveId: expect.any(String),
        agentId: "orin",
        x: 125,
        y: 79,
        sitOnArrival: true,
      }),
      expect.objectContaining({
        type: "character:move",
        moveId: expect.any(String),
        agentId: "mira",
        x: 49,
        y: 79,
        sitOnArrival: true,
      }),
      councilCue,
      manual,
    ]);
    expect(log.every(({ at }) => Number.isFinite(at.getTime()))).toBe(true);

    stop();
    feed.dispatchEvent(manual);
    expect(log).toHaveLength(7);
  } finally {
    stop();
    disconnect();
    feed.stop();
  }
});

test("the log keeps only the latest 50 events", () => {
  const feed = new SyntheticEventFeed();
  let log: readonly LogEntry[] = [];
  const stop = observeEvents(feed, (entry) => {
    log = prependEvent(log, entry);
  });

  feed.start();
  for (let index = 1; index <= 51; index++) {
    feed.dispatchEvent({
      type: "character:speak",
      agentId: "mira",
      text: String(index),
    });
  }
  stop();

  expect(log).toHaveLength(50);
  expect(log[0].event).toMatchObject({ text: "51" });
  expect(log[49].event).toMatchObject({ text: "2" });
});

test("fake news builder validates inputs and creates distinct valid news:item events accepted by the shared feed", () => {
  expect(
    buildFakeNewsEvent({ sourceDisplayName: "  ", title: "Headline" }, 1),
  ).toBeNull();
  expect(
    buildFakeNewsEvent({ sourceDisplayName: "Lantern Wire", title: "  " }, 1),
  ).toBeNull();
  expect(
    buildFakeNewsEvent(
      { sourceDisplayName: "Lantern Wire", title: "Headline" },
      0,
    ),
  ).toBeNull();

  const first = buildFakeNewsEvent(
    {
      sourceDisplayName: " Lantern Wire ",
      title: " Exchange halts withdrawals ",
    },
    1,
  );
  const second = buildFakeNewsEvent(
    { sourceDisplayName: "Lantern Wire", title: "Withdrawals resume" },
    2,
  );
  expect(first).toEqual({
    type: "news:item",
    sourceUrl: "https://fake-news.invalid/?id=Lantern+Wire",
    sourceDisplayName: "Lantern Wire",
    identity: expect.any(String),
    title: "Exchange halts withdrawals",
    cursor: 1,
  });
  expect(second?.sourceUrl).toBe(first?.sourceUrl);
  expect(second?.identity).not.toBe(first?.identity);

  const feed = new SyntheticEventFeed();
  let log: readonly LogEntry[] = [];
  const stop = observeEvents(feed, (entry) => {
    log = prependEvent(log, entry);
  });
  const game = new Game();
  const disconnect = game.connect(feed);

  try {
    feed.start();
    if (!first || !second) throw new Error("Expected fake news events");
    expect(feed.dispatchEvent(first)).toBe(true);
    expect(feed.dispatchEvent(second)).toBe(true);

    expect(game.news.outlets).toHaveLength(1);
    expect(game.news.vehicles).toHaveLength(2);
    expect(log.map(({ event }) => event)).toEqual([second, first]);
  } finally {
    stop();
    disconnect();
    feed.stop();
  }
});
