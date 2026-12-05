import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { parseApiConfig } from "../src/api-config";

const usage = `Usage: pnpm --filter @swarmex/api news:count [--source <displayName>] [--limit <n>]

Reads the SQLite file from the same config the host uses (SWARMEX_API_CONFIG, else
apps/api/config.json) and reports News Items per News Source. SQLite paths are relative to
the process working directory, which this script shares with the host: apps/api.`;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    source: { type: "string" },
    limit: { type: "string", default: "3" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(usage);
  process.exit(0);
}
const limit = Number(values.limit);
if (!Number.isInteger(limit) || limit < 0) fail(usage);

const configSource =
  process.env.SWARMEX_API_CONFIG ?? new URL("../config.json", import.meta.url);
const configUrl =
  configSource instanceof URL ? configSource : pathToFileURL(configSource);

let config: unknown;
try {
  config = JSON.parse(readFileSync(configUrl, "utf8"));
} catch {
  fail(
    `Could not read API config at ${String(configSource)}. See config.example.json.`,
  );
}

let apiConfig: ReturnType<typeof parseApiConfig>;
try {
  apiConfig = parseApiConfig(config);
} catch (error) {
  fail((error as Error).message);
}
const { news } = apiConfig;
if (!news)
  fail("Enable the news section in the API config to count stored items.");

let database: DatabaseSync;
try {
  database = new DatabaseSync(news.databasePath, { readOnly: true });
} catch {
  fail(
    `Could not open ${news.databasePath} read-only. Start the host with \`pnpm dev:api\` to create it, or point SWARMEX_API_CONFIG at the config it uses.`,
  );
}

try {
  const counts = database
    .prepare(
      `SELECT source_display_name AS source, COUNT(*) AS items, MAX(cursor) AS lastCursor
       FROM news_items GROUP BY source_display_name`,
    )
    .all() as { source: string; items: number; lastCursor: number }[];
  const stored = new Map(counts.map((row) => [row.source, row]));
  // Configured sources first, in config order, so a silent feed shows 0 rather than nothing.
  const order = [
    ...news.sources.map((source) => source.displayName),
    ...counts.map((row) => row.source),
  ].filter((source, index, all) => all.indexOf(source) === index);
  const configured = new Set(news.sources.map((source) => source.displayName));
  const rows = order
    .filter((source) => !values.source || source === values.source)
    .map((source) => ({
      source,
      note: configured.has(source) ? "" : " (not in config)",
      items: stored.get(source)?.items ?? 0,
      lastCursor: stored.get(source)?.lastCursor ?? 0,
    }));

  console.log(`News Items in ${news.databasePath}\n`);
  const width = Math.max(
    6,
    ...rows.map((row) => row.source.length + row.note.length),
  );
  console.log(`${"source".padEnd(width)}  items  last cursor`);
  for (const row of rows) {
    console.log(
      `${(row.source + row.note).padEnd(width)}  ${String(row.items).padStart(5)}  ${String(row.lastCursor).padStart(11)}`,
    );
  }
  if (rows.length === 0) console.log("(no matching News Source)");
  if (rows.length > 0 && rows.every((row) => row.items === 0))
    console.log(
      "\nNo News Items yet. The first poll stores a full feed, so check the host log for `Could not poll News Source`.",
    );

  if (limit > 0) {
    const recent = database.prepare(
      `SELECT cursor, source_display_name AS source, title FROM news_items
         WHERE source_display_name = ? ORDER BY cursor DESC LIMIT ?`,
    );
    for (const row of rows) {
      const items = recent.all(row.source, limit) as {
        cursor: number;
        title: string;
      }[];
      if (items.length === 0) continue;
      console.log(`\n${row.source}`);
      for (const item of items)
        console.log(`  #${item.cursor}  ${item.title.slice(0, 100)}`);
    }
  }
} finally {
  database.close();
}
