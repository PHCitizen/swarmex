import { randomUUID } from "node:crypto";
import type { AppEvent } from "../app-event";
import type { FakeNewsConfig } from "./config";

const headlines = [
  "Moonberry market opens a rooftop greenhouse",
  "Clockwork trams return to Lantern Square",
  "Cloudport library lends its first pocket telescope",
  "Windmill café wins the city's floating pie contest",
];

export function startFakeNews(
  { news_id, new_item_ms }: FakeNewsConfig,
  events: Pick<AppEvent, "dispatchEvent">,
): () => void {
  const providers = news_id.map((id) => ({
    sourceDisplayName: id,
    sourceUrl: `https://fake-news.invalid/?${new URLSearchParams({ id })}`,
  }));
  let cursor = 0;
  const timer = setInterval(() => {
    const provider = providers[Math.floor(Math.random() * providers.length)];
    const headline = headlines[Math.floor(Math.random() * headlines.length)];
    events.dispatchEvent({
      type: "news:item",
      ...provider,
      identity: randomUUID(),
      title: `[Fake] ${headline}`,
      cursor: ++cursor,
    });
  }, new_item_ms);
  return () => clearInterval(timer);
}
