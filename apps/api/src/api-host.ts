import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { AppEvent } from "./app-event";
import { createNews } from "./news";
import { parseNewsConfig } from "./news-config";
import { registerNewsLogger } from "./news-logger";
import { createApi } from "./provider-proxy";

type HostOptions = {
  config: unknown;
  port: number;
  hostname: string;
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
  logger = console,
}: HostOptions) {
  const allowedHosts = new Set([`${hostname}:${port}`, `localhost:${port}`]);
  let providerConfig = config;
  let newsConfig: ReturnType<typeof parseNewsConfig> | undefined;
  if (config && typeof config === "object" && "news" in config) {
    const { news, ...provider } = config;
    newsConfig = parseNewsConfig(news);
    providerConfig = provider;
  }
  const app = createApi({ config: providerConfig, allowedHosts });
  const events = new AppEvent();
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
  allowedHosts.add(`${hostname}:${actualPort}`);
  allowedHosts.add(`localhost:${actualPort}`);
  news?.start();
  let stopping: Promise<void> | undefined;
  return {
    url: `http://${hostname.includes(":") ? `[${hostname}]` : hostname}:${actualPort}`,
    stop(): Promise<void> {
      stopping ??= (async () => {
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
