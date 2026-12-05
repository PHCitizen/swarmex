import * as t from "@sinclair/typebox";

const sourceSchema = t.Object(
  {
    url: t.String(),
    displayName: t.String({ pattern: "\\S" }),
    pollIntervalMs: t.Integer({ minimum: 1, maximum: 2_147_483_647 }),
  },
  { additionalProperties: false },
);

export const newsConfigSchema = t.Object(
  {
    databasePath: t.String({ pattern: "\\S" }),
    sources: t.Array(sourceSchema, { minItems: 1 }),
  },
  { additionalProperties: false },
);

export const fakeNewsConfigSchema = t.Object(
  {
    news_id: t.Array(t.String({ pattern: "\\S" }), { minItems: 1 }),
    new_item_ms: t.Integer({ minimum: 1, maximum: 2_147_483_647 }),
  },
  { additionalProperties: false },
);

export type FakeNewsConfig = t.Static<typeof fakeNewsConfigSchema>;

export function assertNewsSourceUrls(
  config: t.Static<typeof newsConfigSchema>,
): void {
  for (const [index, { url }] of config.sources.entries()) {
    const parsed = URL.parse(url);
    if (
      !parsed ||
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      parsed.hash
    ) {
      throw new Error(
        `Invalid API config at /news/sources/${index}/url: expected an absolute HTTP(S) URL without credentials or a fragment.`,
      );
    }
  }
}
