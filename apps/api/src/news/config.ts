import * as t from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

const newsConfigSchema = t.Object(
  {
    databasePath: t.String({ pattern: "\\S" }),
    source: t.Object(
      {
        url: t.String(),
        displayName: t.String({ pattern: "\\S" }),
        pollIntervalMs: t.Integer({ minimum: 1, maximum: 2_147_483_647 }),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export function parseNewsConfig(value: unknown) {
  if (!Value.Check(newsConfigSchema, value)) {
    throw new Error(
      "Invalid News config: expected databasePath and source with url, displayName, and integer pollIntervalMs (1–2147483647).",
    );
  }
  const url = URL.parse(value.source.url);
  if (
    !url ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error(
      "Invalid News config: source.url must be an absolute HTTP(S) URL without credentials or a fragment.",
    );
  }
  return value;
}
