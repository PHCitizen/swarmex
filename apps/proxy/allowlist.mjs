import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

const configSchema = Type.Object(
  {
    allowedHosts: Type.Array(
      Type.Object(
        {
          protocol: Type.Union([Type.Literal("http"), Type.Literal("https")]),
          host: Type.String({
            pattern: "^(?:[a-zA-Z0-9.-]+|\\[[0-9a-fA-F:]+\\])(?::[0-9]+)?$",
          }),
        },
        { additionalProperties: false },
      ),
    ),
  },
  { additionalProperties: false },
);

export function createAllowlist(config) {
  if (!Value.Check(configSchema, config)) {
    throw new Error(
      "Expected config.json with allowedHosts entries containing an http/https protocol and a host (optionally with a port).",
    );
  }

  const origins = new Set(
    config.allowedHosts.map(({ protocol, host }, index) => {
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
