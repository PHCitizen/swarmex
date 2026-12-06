import { expect, test } from "@playwright/test";
import { AppEvent } from "../src/app-event";
import {
  deliveryPoint,
  deliveryRoute,
  outletSlots,
} from "../src/game/news/city-layout";
import { DeliveryVehicle } from "../src/game/news/delivery-vehicle";
import { NewsCity } from "../src/game/news/news-city";
import { outletAppearance } from "../src/game/news/outlet-appearance";

let nextCursor = 0;

function item(
  sourceUrl: string,
  displayName: string,
  identity: string,
  title = "Headline",
) {
  nextCursor += 1;
  return {
    type: "news:item" as const,
    sourceUrl,
    sourceDisplayName: displayName,
    identity,
    title,
    cursor: nextCursor,
  };
}

test("one outlet per source is created on first contact and reused afterwards", () => {
  const events = new AppEvent();
  const city = new NewsCity();
  const disconnect = city.connect(events);

  events.dispatchEvent(item("https://bbc/rss", "BBC News", "a"));
  expect(city.outlets).toHaveLength(1);
  expect(city.outlets[0]).toMatchObject({
    sourceUrl: "https://bbc/rss",
    displayName: "BBC News",
    slot: { index: 0, side: "north" },
  });
  expect(city.vehicles).toHaveLength(1);

  events.dispatchEvent(item("https://bbc/rss", "BBC News", "b"));
  expect(city.outlets).toHaveLength(1);
  expect(city.vehicles).toHaveLength(2);

  events.dispatchEvent(item("https://coindesk/rss", "CoinDesk", "a"));
  expect(city.outlets).toHaveLength(2);
  expect(city.outlets[1]).toMatchObject({
    sourceUrl: "https://coindesk/rss",
    slot: { index: 1, side: "north" },
  });

  disconnect();
  events.dispatchEvent(item("https://abc/rss", "ABC News", "a"));
  expect(city.outlets).toHaveLength(2);
});

test("Moonberry Post stays before Lantern Wire even when Lantern news arrives first", () => {
  const events = new AppEvent();
  const city = new NewsCity();
  const disconnect = city.connect(events);
  events.dispatchEvent(item("https://lantern/rss", "Lantern Wire", "a"));
  const lantern = city.outlets[0];
  events.dispatchEvent(item("https://bbc/rss", "BBC News", "a"));
  events.dispatchEvent(item("https://moonberry/rss", "Moonberry Post", "a"));
  expect(city.outlets.map(({ displayName }) => displayName)).toEqual([
    "Moonberry Post",
    "Lantern Wire",
    "BBC News",
  ]);
  expect(city.outlets[0].slot.centerX).toBeLessThan(
    city.outlets[1].slot.centerX,
  );
  expect(city.outlets[1]).toBe(lantern);
  expect(
    city.vehicles.find(({ sourceUrl }) => sourceUrl === lantern.sourceUrl)
      ?.position,
  ).toEqual(lantern.slot.bay);
  disconnect();
});

test("outlet plots fill the north row before spilling south", () => {
  expect(outletSlots.map((slot) => slot.side)).toEqual([
    "north",
    "north",
    "north",
    "north",
    "south",
    "south",
    "south",
    "south",
  ]);
  // The north and south rows share columns, so the fifth provider sits below
  // the first rather than beside it.
  expect(outletSlots[0].centerX).toBe(outletSlots[4].centerX);
  expect(new Set(outletSlots.map((slot) => slot.centerX)).size).toBe(4);
});

test("a retried article identity never spawns another delivery", () => {
  const events = new AppEvent();
  const city = new NewsCity();
  city.connect(events);

  events.dispatchEvent(item("https://bbc/rss", "BBC News", "a"));
  events.dispatchEvent({
    ...item("https://bbc/rss", "BBC News", "a"),
    title: "Edited headline",
    cursor: 999,
  });

  expect(city.outlets).toHaveLength(1);
  expect(city.vehicles).toHaveLength(1);
});

test("news delivery preserves publication time and original article URL in the Mailbox", () => {
  const events = new AppEvent();
  const city = new NewsCity();
  const stop = city.connect(events);
  const article = {
    ...item(
      "https://company.example/feed",
      "Company",
      "release-1",
      "Official release",
    ),
    publishedAt: "2026-12-06T12:00:00.000Z",
    articleUrl: "https://company.example/releases/1",
  };
  events.dispatchEvent(article);
  for (
    let elapsed = 0;
    !city.mailbox.hasUnread() && elapsed < 60_000;
    elapsed += 50
  )
    city.advance(50);
  expect(city.mailbox.takeAll()).toEqual([
    {
      sourceUrl: "https://company.example/feed",
      sourceDisplayName: "Company",
      identity: "release-1",
      title: "Official release",
      cursor: article.cursor,
      publishedAt: "2026-12-06T12:00:00.000Z",
      articleUrl: "https://company.example/releases/1",
    },
  ]);
  stop();
});

test("a vehicle dwells at the mailbox and returns to its exact origin bay", () => {
  const slot = outletSlots[6];
  const vehicle = new DeliveryVehicle({
    id: 1,
    sourceUrl: "https://coindesk/rss",
    title: "Markets report",
    accent: 0x74ead8,
    route: deliveryRoute(slot),
    startDelayMs: 0,
  });

  let delivered = false;
  for (let elapsed = 0; elapsed < 60_000 && !vehicle.done; elapsed += 16) {
    if (vehicle.advance(16)) {
      delivered = true;
      expect(vehicle.delivering).toBe(true);
      expect(vehicle.position).toEqual(deliveryPoint);
    }
  }

  expect(delivered).toBe(true);
  expect(vehicle.done).toBe(true);
  expect(vehicle.position).toEqual(slot.bay);
});

test("provider appearance is stable per name and varied between names", () => {
  expect(outletAppearance("BBC News", "north")).toEqual(
    outletAppearance("BBC News", "north"),
  );

  const names = ["BBC News", "CoinDesk", "ABC News", "Reuters", "NPR"];
  const signatures = new Set(
    names.map((name) => JSON.stringify(outletAppearance(name, "south"))),
  );
  expect(signatures.size).toBeGreaterThan(1);

  for (const name of names) {
    const appearance = outletAppearance(name, "north");
    expect(appearance.width).toBeGreaterThanOrEqual(68);
    expect(appearance.width).toBeLessThanOrEqual(94);
    expect(appearance.depth).toBeLessThanOrEqual(74);
  }
});

test("the city publishes the delivered headline and expires it", () => {
  const events = new AppEvent();
  const city = new NewsCity();
  city.connect(events);
  events.dispatchEvent(
    item("https://bbc/rss", "BBC News", "a", "Breaking story"),
  );

  expect(city.delivered).toBeNull();
  for (let guard = 0; !city.delivered && guard < 10_000; guard++) {
    city.advance(50);
  }
  expect(city.delivered).toMatchObject({
    title: "Breaking story",
    displayName: "BBC News",
  });

  for (let elapsed = 0; elapsed < 9_000; elapsed += 100) city.advance(100);
  expect(city.delivered).toBeNull();

  for (let guard = 0; city.vehicles.length > 0 && guard < 20_000; guard++) {
    city.advance(100);
  }
  expect(city.vehicles).toHaveLength(0);
});
