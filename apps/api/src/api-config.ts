import * as t from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import {
  assertNewsSourceUrls,
  fakeNewsConfigSchema,
  newsConfigSchema,
} from "./news/config";
import { allowedHostsSchema } from "./provider/allowlist";

const apiConfigSchema = t.Object(
  {
    allowedHosts: allowedHostsSchema,
    news: t.Optional(newsConfigSchema),
    fakeNews: t.Optional(fakeNewsConfigSchema),
  },
  { additionalProperties: false },
);

export function parseApiConfig(value: unknown) {
  if (!Value.Check(apiConfigSchema, value)) {
    const error = Value.Errors(apiConfigSchema, value).First();
    throw new Error(
      `Invalid API config at ${error?.path || "/"}: ${error?.message ?? "invalid value"}.`,
    );
  }
  if (value.news) assertNewsSourceUrls(value.news);
  return value;
}
