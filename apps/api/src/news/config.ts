import * as t from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

const sourceSchema = t.Object(
  {
    url: t.String(),
    displayName: t.String({ pattern: "\\S" }),
    pollIntervalMs: t.Integer({ minimum: 1, maximum: 2_147_483_647 }),
  },
  { additionalProperties: false },
);

const newsConfigSchema = t.Object(
  {
    databasePath: t.String({ pattern: "\\S" }),
    sources: t.Array(sourceSchema, { minItems: 1 }),
  },
  { additionalProperties: false },
);

function assertHttpUrl(url: string): void {
  const parsed = URL.parse(url);
  if (
    !parsed ||
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.hash
  ) {
    throw new Error(
      "Invalid News config: each sources[].url must be an absolute HTTP(S) URL without credentials or a fragment.",
    );
  }
}

export function parseNewsConfig(value: unknown) {
  if (!Value.Check(newsConfigSchema, value)) {
    throw new Error(
      "Invalid News config: expected databasePath and a non-empty sources array, each with url, displayName, and integer pollIntervalMs (1–2147483647).",
    );
  }
  for (const source of value.sources) assertHttpUrl(source.url);
  return value;
}
