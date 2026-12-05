import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startApiHost } from "./api-host";

const configSource =
  process.env.SWARMEX_API_CONFIG ?? new URL("../config.json", import.meta.url);
const configUrl =
  configSource instanceof URL ? configSource : pathToFileURL(configSource);
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "127.0.0.1";

let config: unknown = { allowedHosts: [] };
try {
  config = JSON.parse(readFileSync(configUrl, "utf8"));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code === "ENOENT") {
    console.log(
      `No API config at ${String(configSource)}; starting without a provider allowlist or News ingestion. See config.example.json.`,
    );
  } else {
    console.error(
      `Could not read API config at ${String(configSource)}. See config.example.json.`,
      error,
    );
    process.exit(1);
  }
}

try {
  const api = await startApiHost({
    config,
    port,
    hostname: host,
    coingecko: {
      apiKey: process.env.COINGECKO_API_KEY,
      cachePath:
        process.env.COINGECKO_CACHE_PATH ||
        fileURLToPath(new URL("../coingecko-cache.json", import.meta.url)),
    },
  });
  console.log(`Swarmex API listening on ${api.url}`);
  const shutdown = () => {
    void api.stop().catch((error) => {
      console.error("Could not stop the Swarmex API cleanly.", error);
      process.exitCode = 1;
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
} catch (error) {
  console.error(`Could not start the Swarmex API on ${host}:${port}.`, error);
  process.exit(1);
}
