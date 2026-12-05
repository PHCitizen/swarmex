import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import * as t from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { type MarketSnapshot, utcDay } from "@swarmex/market-data";

const positive = t.Number({ exclusiveMinimum: 0 });
const metric = t.Union([t.Number({ minimum: 0 }), t.Null()]);
const observation = t.Object(
  {
    priceUsd: t.Union([positive, t.Null()]),
    volume24hUsd: metric,
    marketCapUsd: metric,
    fdvUsd: metric,
    closes: t.Array(
      t.Object(
        { at: t.Integer({ minimum: 0 }), priceUsd: positive },
        { additionalProperties: false },
      ),
    ),
  },
  { additionalProperties: false },
);
const snapshotSchema = t.Object(
  {
    observedAt: t.String(),
    assets: t.Record(t.String(), observation, { minProperties: 1 }),
  },
  { additionalProperties: false },
);

export async function readSnapshotFile(
  path: string,
  coinIds: readonly string[],
) {
  let contents: string;
  try {
    contents = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  const snapshot: unknown = JSON.parse(contents);
  if (!Value.Check(snapshotSchema, snapshot))
    throw new Error("Invalid snapshot.");
  const at = Date.parse(snapshot.observedAt);
  if (
    !Number.isFinite(at) ||
    new Date(at).toISOString() !== snapshot.observedAt
  )
    throw new Error("Invalid observation time.");
  for (const [id, { closes }] of Object.entries(snapshot.assets)) {
    if (!coinIds.includes(id)) throw new Error("Unsupported asset.");
    let previous = -1;
    for (const close of closes) {
      if (
        close.at <= previous ||
        close.at !== utcDay(close.at) ||
        close.at >= utcDay(at)
      )
        throw new Error("Invalid daily close.");
      previous = close.at;
    }
  }
  return { at, snapshot };
}

export async function writeSnapshotFile(
  path: string,
  snapshot: MarketSnapshot,
) {
  await mkdir(dirname(path), { recursive: true });
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, JSON.stringify(snapshot), { flag: "wx" });
    await rename(temporaryPath, path);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => {});
    throw error;
  }
}
