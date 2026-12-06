import { setTimeout as wait } from "node:timers/promises";
import Parser from "rss-parser";

export type FeedSource = {
  url: string;
  displayName: string;
  pollIntervalMs: number;
};

export type FetchedItem = {
  identity: string;
  title: string;
  publishedAt?: string;
  articleUrl?: string;
};

// Workers own fetching and scheduling, never storage or event dispatch.
export function startFeedWorker(
  source: FeedSource,
  save: (items: FetchedItem[]) => void,
): () => Promise<void> {
  const controller = new AbortController();
  const { signal } = controller;
  const parser = new Parser();
  const finished = run();

  async function run(): Promise<void> {
    while (!signal.aborted) {
      try {
        const response = await fetch(source.url, { signal });
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error(`Feed returned HTTP ${response.status}`);
        }
        const feed = await parser.parseString(await response.text());
        const items: FetchedItem[] = [];
        for (const entry of feed.items) {
          // Empty XML elements with attributes can be objects despite parser typings.
          const guid = typeof entry.guid === "string" ? entry.guid.trim() : "";
          const atomId = typeof entry.id === "string" ? entry.id.trim() : "";
          const link = typeof entry.link === "string" ? entry.link.trim() : "";
          const identity = guid || atomId || link;
          if (identity) {
            const at = Date.parse(entry.isoDate ?? entry.pubDate ?? "");
            const article = URL.parse(link);
            items.push({
              identity,
              title: entry.title ?? "",
              ...(Number.isFinite(at)
                ? { publishedAt: new Date(at).toISOString() }
                : {}),
              ...(article &&
              ["https:", "http:"].includes(article.protocol) &&
              !article.username &&
              !article.password
                ? { articleUrl: article.href }
                : {}),
            });
          }
        }
        if (!signal.aborted) save(items);
      } catch (error) {
        if (signal.aborted) return;
        console.error(
          `Could not poll News Source ${source.displayName}.`,
          error,
        );
      }
      try {
        await wait(source.pollIntervalMs, undefined, { signal });
      } catch (error) {
        if (signal.aborted) return;
        throw error;
      }
    }
  }

  return async () => {
    controller.abort();
    await finished;
  };
}
