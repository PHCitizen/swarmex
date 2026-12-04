import { readFileSync } from "node:fs";
import { createApi } from "./provider-proxy";

const configPath =
  process.env.SWARMEX_API_CONFIG ?? new URL("../config.json", import.meta.url);
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "127.0.0.1";

let config: unknown;
try {
  config = JSON.parse(
    readFileSync(
      configPath instanceof URL
        ? configPath
        : new URL(configPath, import.meta.url),
      "utf8",
    ),
  );
} catch (error) {
  console.error(
    `Could not read provider config at ${String(configPath)}. See config.example.json.`,
    error,
  );
  process.exit(1);
}

const allowedHosts = new Set([`${host}:${port}`, `localhost:${port}`]);
const app = createApi({ config, allowedHosts });

try {
  app.listen({ port, hostname: host }, () => {
    console.log(`Swarmex API listening on http://${host}:${port}`);
  });
} catch (error) {
  console.error(`Could not start the Swarmex API on ${host}:${port}.`, error);
  process.exit(1);
}
