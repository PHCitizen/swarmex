#!/usr/bin/env bash
set -euo pipefail

mode=$1
shift
if [[ ${1:-} == -- ]]; then shift; fi
export HOST=${HOST:-127.0.0.1}

# Bash cannot bind a TCP port itself. Use Node to test the same host as the API.
port=$(node --input-type=module - "$@" <<'JS'
import { once } from "node:events";
import { createServer } from "node:net";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: { port: { type: "string" }, "strict-port": { type: "boolean" } },
});
const requested = values.port ?? process.env.PORT ?? "8787";
if (!/^\d+$/.test(requested) || Number(requested) > 65535) {
  console.error(`Invalid API port: ${requested}. Expected 0–65535.`);
  process.exit(1);
}

const server = createServer();
for (let port = Number(requested); ; port++) {
  server.listen({ port, host: process.env.HOST });
  try {
    await once(server, "listening");
    console.log(server.address().port);
    server.close();
    break;
  } catch (error) {
    if (values["strict-port"] || port === 65535 || error.code !== "EADDRINUSE") {
      console.error(`Could not bind API port ${port}: ${error.message}`);
      process.exit(1);
    }
  }
}
JS
)

export PORT=$port
if [[ $mode == api ]]; then
  exec pnpm --filter @swarmex/api dev
fi

proxy_host=$HOST
if [[ $proxy_host == *:* ]]; then proxy_host="[$proxy_host]"; fi
export SWARMEX_API_URL="http://$proxy_host:$PORT"
exec pnpm --parallel --filter @swarmex/api --filter @swarmex/web run dev
