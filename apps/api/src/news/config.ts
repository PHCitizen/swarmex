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
    sources: t.Array(sourceSchema),
    manualTestIngestion: t.Optional(t.Boolean()),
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

export function isNewsSourceUrl(url: string): boolean {
  const parsed = URL.parse(url);
  return Boolean(
    /^https?:\/\//i.test(url) &&
      parsed &&
      !parsed.username &&
      !parsed.password &&
      !url.includes("#"),
  );
}

export function assertNewsConfig(
  config: t.Static<typeof newsConfigSchema>,
): void {
  if (!config.manualTestIngestion && config.sources.length === 0) {
    throw new Error(
      "Invalid API config at /news/sources: expected at least one feed unless manual test ingestion is enabled.",
    );
  }
  for (const [index, { url }] of config.sources.entries()) {
    if (!isNewsSourceUrl(url)) {
      throw new Error(
        `Invalid API config at /news/sources/${index}/url: expected an absolute HTTP(S) URL without credentials or a fragment.`,
      );
    }
  }
}
