import { readFileSync } from "node:fs";
import { createProxy } from "./proxy.mjs";

try {
  const config = JSON.parse(
    readFileSync(new URL("./config.json", import.meta.url), "utf8"),
  );
  const server = createProxy(config);
  server.once("error", (error) => {
    console.error(`Could not start provider proxy: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(8787, "127.0.0.1", () =>
    console.log("Provider proxy listening on http://127.0.0.1:8787"),
  );
} catch (error) {
  console.error(
    `Could not start provider proxy. Check apps/proxy/config.json (see config.example.json). ${error.message}`,
  );
  process.exitCode = 1;
}
