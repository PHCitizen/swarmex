import { DatabaseSync } from "node:sqlite";
import type { AppEvent } from "../app-event";
import {
  type FeedSource,
  type FetchedItem,
  startFeedWorker,
} from "./feed-worker";

export type NewsItem = {
  cursor: number;
  sourceUrl: string;
  identity: string;
  title: string;
  sourceDisplayName: string;
  publishedAt?: string;
  articleUrl?: string;
};

export type NewsOptions = {
  databasePath: string;
  sources: FeedSource[];
  events: Pick<AppEvent, "dispatchEvent">;
};

/** Open storage first so subscribers can capture their cursor before start(). */
export function createNews({ databasePath, sources, events }: NewsOptions) {
  const database = new DatabaseSync(databasePath);
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS news_items (
        cursor INTEGER PRIMARY KEY AUTOINCREMENT,
        source_url TEXT NOT NULL,
        identity TEXT NOT NULL,
        title TEXT NOT NULL,
        source_display_name TEXT NOT NULL,
        UNIQUE (source_url, identity)
      )
    `);
    const columns = database.prepare("PRAGMA table_info(news_items)").all() as {
      name: string;
    }[];
    if (!columns.some((column) => column.name === "published_at"))
      database.exec("ALTER TABLE news_items ADD COLUMN published_at TEXT");
    if (!columns.some((column) => column.name === "article_url"))
      database.exec("ALTER TABLE news_items ADD COLUMN article_url TEXT");
  } catch (error) {
    database.close();
    throw error;
  }
  const insert = database.prepare(`
    INSERT INTO news_items (source_url, identity, title, source_display_name, published_at, article_url)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (source_url, identity) DO NOTHING
  `);
  const read = database.prepare(`
    SELECT cursor, source_url AS sourceUrl, identity, title,
           source_display_name AS sourceDisplayName, published_at AS publishedAt, article_url AS articleUrl
    FROM news_items WHERE cursor > ? ORDER BY cursor ASC
  `);
  const current = database.prepare(
    "SELECT COALESCE(MAX(cursor), 0) AS cursor FROM news_items",
  );
  let stopWorkers: (() => Promise<void>)[] | undefined;
  let stopping: Promise<void> | undefined;

  function save(source: FeedSource, items: FetchedItem[]): void {
    const before = (current.get() as { cursor: number }).cursor;
    let added = 0;
    database.exec("BEGIN");
    try {
      for (const item of items) {
        added += Number(
          insert.run(
            source.url,
            item.identity,
            item.title,
            source.displayName,
            item.publishedAt ?? null,
            item.articleUrl ?? null,
          ).changes,
        );
      }
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
    if (added === 0) return;
    events.dispatchEvent({ type: "news:added" });
    // Read the committed rows back so the payload matches storage exactly.
    // Only genuinely inserted rows have cursors above `before`, so retries
    // and duplicate-only polls never produce another `news:item`.
    for (const item of readItems(before)) {
      events.dispatchEvent({
        type: "news:item",
        sourceUrl: item.sourceUrl,
        sourceDisplayName: item.sourceDisplayName,
        identity: item.identity,
        title: item.title,
        cursor: item.cursor,
        ...(item.publishedAt ? { publishedAt: item.publishedAt } : {}),
        ...(item.articleUrl ? { articleUrl: item.articleUrl } : {}),
      });
    }
  }

  function readItems(cursor: number): NewsItem[] {
    return (
      read.all(cursor) as (NewsItem & {
        publishedAt: string | null;
        articleUrl: string | null;
      })[]
    ).map(({ publishedAt, articleUrl, ...item }) => ({
      ...item,
      ...(publishedAt ? { publishedAt } : {}),
      ...(articleUrl ? { articleUrl } : {}),
    }));
  }

  return {
    currentCursor(): number {
      return (current.get() as { cursor: number }).cursor;
    },
    readAfter(cursor: number): NewsItem[] {
      return readItems(cursor);
    },
    start(): void {
      if (stopping) throw new Error("Cannot start a stopped News module.");
      stopWorkers ??= sources.map((source) =>
        startFeedWorker(source, (items) => save(source, items)),
      );
    },
    stop(): Promise<void> {
      stopping ??= (async () => {
        if (stopWorkers) {
          await Promise.all(stopWorkers.map((stop) => stop()));
        }
        database.close();
      })();
      return stopping;
    },
  };
}
