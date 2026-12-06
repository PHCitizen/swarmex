import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { node } from "@elysiajs/node";
import { Elysia } from "elysia";
import { parseApiConfig } from "./api-config";
import { AppEvent } from "./app-event";
import { failure } from "./http-response";
import {
  type CoinGeckoOptions,
  createCoinGeckoMarket,
} from "./market/coingecko";
import { createNews } from "./news";
import { startFakeNews } from "./news/fake-news";
import { registerNewsLogger } from "./news/logger";
import { createManualNewsRoute } from "./news/manual-route";
import { createApi } from "./provider/proxy";

type HostOptions = {
  config: unknown;
  port: number;
  hostname: string;
  newsStartupDelayMs?: number;
  coingecko?: CoinGeckoOptions;
  logger?: Pick<Console, "log" | "error">;
};

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (
        error &&
        (error as NodeJS.ErrnoException).code !== "ERR_SERVER_NOT_RUNNING"
      )
        reject(error);
      else resolve();
    });
    server.closeAllConnections();
  });
}

export async function startApiHost({
  config,
  port,
  hostname,
  newsStartupDelayMs = 60_000,
  coingecko,
  logger = console,
}: HostOptions) {
  const allowedRequestHosts = new Set<string>();
  const { allowedHosts, news: newsConfig, fakeNews } = parseApiConfig(config);
  const events = new AppEvent();
  const app = new Elysia({ adapter: node() })
    .onRequest(({ request }) => {
      // Reject unexpected authorities before routing, including DNS rebinding.
      const host = request.headers.get("host")?.toLowerCase() ?? "";
      if (!allowedRequestHosts.has(host)) {
        return failure(403, "Use the local API address.");
      }
    })
    .use(createApi({ allowedHosts, events }))
    .use(createCoinGeckoMarket(coingecko));

  let news: ReturnType<typeof createNews> | undefined;
  let unsubscribe: (() => void) | undefined;
  if (newsConfig) {
    try {
      news = createNews({ ...newsConfig, events });
    } catch (cause) {
      throw new Error(
        `Could not open News SQLite database at ${newsConfig.databasePath}.`,
        { cause },
      );
    }
    unsubscribe = registerNewsLogger(events, news, logger);
  }

  if (newsConfig?.manualTestIngestion && news) {
    app.use(createManualNewsRoute(news.submitManual));
  }

  let server: Server | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      app.listen({ port, hostname }, (info) => {
        server = (info as unknown as { node: { server: Server } }).node.server;
        const native = server;
        const ready = () => {
          native.off("error", reject);
          resolve();
        };
        native.once("error", reject);
        if (native.listening) ready();
        else native.once("listening", ready);
      });
    });
  } catch (error) {
    unsubscribe?.();
    await news?.stop();
    if (server) await closeServer(server);
    throw error;
  }

  const listeningServer = server as Server;
  const actualPort = (listeningServer.address() as AddressInfo).port;
  const urlHost = hostname.includes(":") ? `[${hostname}]` : hostname;
  allowedRequestHosts.add(`${urlHost.toLowerCase()}:${actualPort}`);
  allowedRequestHosts.add(`localhost:${actualPort}`);
  if (actualPort === 80) {
    allowedRequestHosts.add(urlHost.toLowerCase());
    allowedRequestHosts.add("localhost");
  }
  const newsStartupTimer = news && setTimeout(news.start, newsStartupDelayMs);
  const stopFakeNews = fakeNews && startFakeNews(fakeNews, events);
  let stopping: Promise<void> | undefined;
  return {
    url: `http://${urlHost}:${actualPort}`,
    stop(): Promise<void> {
      stopping ??= (async () => {
        clearTimeout(newsStartupTimer);
        stopFakeNews?.();
        unsubscribe?.();
        try {
          await news?.stop();
        } finally {
          await closeServer(listeningServer);
        }
      })();
      return stopping;
    },
  };
}
