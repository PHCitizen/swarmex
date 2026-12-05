import type { Events } from "@swarmex/events";

export type FakeNewsDraft = Readonly<{
  sourceDisplayName: string;
  title: string;
}>;

export const defaultFakeNewsSources = [
  "Lantern Wire",
  "Moonberry Post",
  "CoinDesk",
] as const;

export const fakeNewsSamples = [
  {
    label: "Routine sample",
    sourceDisplayName: "Moonberry Post",
    title: "Analysts debate weekend crypto trading volume",
  },
  {
    label: "Qualifying sample",
    sourceDisplayName: "Lantern Wire",
    title: "Major exchange halts withdrawals after hot-wallet exploit",
  },
] as const;

let sequence = 0;

function createFakeNewsIdentity(): string {
  sequence += 1;
  const unique =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${sequence}`;
  return `fake-news-${unique}`;
}

/** Builds a validated `news:item` event for a debugger fake-news submission. */
export function buildFakeNewsEvent(
  draft: FakeNewsDraft,
  cursor: number,
  identity = createFakeNewsIdentity(),
): Extract<Events, { type: "news:item" }> | null {
  const sourceDisplayName = draft.sourceDisplayName.trim();
  const title = draft.title.trim();
  if (!sourceDisplayName || !title || !Number.isInteger(cursor) || cursor < 1) {
    return null;
  }
  const sourceUrl = `https://fake-news.invalid/?${new URLSearchParams({
    id: sourceDisplayName,
  })}`;
  return {
    type: "news:item",
    sourceUrl,
    sourceDisplayName,
    identity,
    title,
    cursor,
  };
}
