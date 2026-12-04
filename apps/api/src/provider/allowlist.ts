import * as t from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

const configSchema = t.Object(
  {
    allowedHosts: t.Array(
      t.Object(
        {
          protocol: t.Union([t.Literal("http"), t.Literal("https")]),
          host: t.String({
            pattern: "^(?:[a-zA-Z0-9.-]+|\\[[0-9a-fA-F:]+\\])(?::[0-9]+)?$",
          }),
        },
        { additionalProperties: false },
      ),
    ),
  },
  { additionalProperties: false },
);

export type ProviderConfig = t.Static<typeof configSchema>;

export function parseProviderConfig(value: unknown): ProviderConfig {
  if (!Value.Check(configSchema, value)) {
    throw new Error(
      "Expected config with allowedHosts entries containing an http/https protocol and a host, optionally with a port.",
    );
  }
  return value;
}

export function createAllowlist(config: unknown): (url: URL) => boolean {
  const parsed = parseProviderConfig(config);
  const origins = new Set(
    parsed.allowedHosts.map(({ protocol, host }, index) => {
      const origin = URL.parse(`${protocol}://${host}`);
      if (!origin) throw new Error(`Invalid host at allowedHosts[${index}].`);
      return origin.origin;
    }),
  );

  return (url) =>
    Boolean(
      url &&
        !url.username &&
        !url.password &&
        !url.hash &&
        (url.protocol === "http:" || url.protocol === "https:") &&
        origins.has(url.origin),
    );
}
