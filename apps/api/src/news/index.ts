import { DatabaseSync } from "node:sqlite";
import type { AppEvent } from "../app-event";
import {
  type FeedSource,
  type FetchedItem,
  startFeedWorker,
} from "./feed-worker";

export type NewsItem = {
  cursor: number;
  title: string;
  sourceDisplayName: string;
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
  } catch (error) {
    database.close();
    throw error;
  }
  const insert = database.prepare(`
    INSERT INTO news_items (source_url, identity, title, source_display_name)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (source_url, identity) DO NOTHING
  `);
  const read = database.prepare(`
    SELECT cursor, title, source_display_name AS sourceDisplayName
    FROM news_items WHERE cursor > ? ORDER BY cursor ASC
  `);
  const current = database.prepare(
    "SELECT COALESCE(MAX(cursor), 0) AS cursor FROM news_items",
  );
  let stopWorkers: (() => Promise<void>)[] | undefined;
  let stopping: Promise<void> | undefined;

  function save(source: FeedSource, items: FetchedItem[]): void {
    let added = 0;
    database.exec("BEGIN");
    try {
      for (const item of items) {
        added += Number(
          insert.run(source.url, item.identity, item.title, source.displayName)
            .changes,
        );
      }
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
    if (added > 0) events.dispatchEvent({ type: "news:added" });
  }

  return {
    currentCursor(): number {
      return (current.get() as { cursor: number }).cursor;
    },
    readAfter(cursor: number): NewsItem[] {
      return read.all(cursor) as NewsItem[];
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
