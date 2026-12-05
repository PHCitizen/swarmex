import { expect, test } from "@playwright/test";
import { AppEvent, waitForEvent } from "../src/app-event";

test("waits for the first matching event and then unsubscribes", async () => {
  const events = new AppEvent();
  const seen: string[] = [];
  const pending = waitForEvent(
    events,
    "character:speak",
    (event) => {
      seen.push(event.text);
      return event.agentId === "mira";
    },
    { timeout: 1_000 },
  );

  events.dispatchEvent({
    type: "character:speak",
    agentId: "orin",
    text: "ignore",
  });
  const match = {
    type: "character:speak",
    agentId: "mira",
    text: "hello",
  } as const;
  events.dispatchEvent(match);
  events.dispatchEvent({ ...match, text: "later" });

  await expect(pending).resolves.toEqual(match);
  expect(seen).toEqual(["ignore", "hello"]);
});

test("rejects and unsubscribes on timeout", async () => {
  const events = new AppEvent();
  let calls = 0;
  const pending = waitForEvent(
    events,
    "council:start",
    () => {
      calls++;
      return true;
    },
    { timeout: 5 },
  );

  await expect(pending).rejects.toThrow("Timed out waiting for council:start");
  events.dispatchEvent({
    type: "council:start",
    headlines: "Market alert (CoinDesk): Material shock.",
  });
  expect(calls).toBe(0);
});

test("aborting an untimed wait rejects and unsubscribes", async () => {
  const events = new AppEvent();
  const controller = new AbortController();
  let called = false;
  const pending = waitForEvent(
    events,
    "council:start",
    () => {
      called = true;
      return true;
    },
    { signal: controller.signal },
  );

  controller.abort();
  events.dispatchEvent({
    type: "council:start",
    headlines: "Market alert (CoinDesk): Material shock.",
  });
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(called).toBe(false);
});
