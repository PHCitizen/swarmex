import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, get } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { startApiHost } from "../src/api-host";

function completion() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test(
  "without News config the API host still serves health and proxies providers",
  { timeout: 5_000 },
  async (t) => {
    const upstream = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("provider answer");
    });
    t.after(
      () => new Promise<void>((resolve) => upstream.close(() => resolve())),
    );
    upstream.listen(0, "127.0.0.1");
    await once(upstream, "listening");
    const provider = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
    const logs: unknown[][] = [];
    const host = await startApiHost({
      config: {
        allowedHosts: [{ protocol: "http", host: new URL(provider).host }],
      },
      port: 0,
      hostname: "127.0.0.1",
      logger: { log: (...args) => logs.push(args), error: assert.fail },
    });
    t.after(() => host.stop());

    assert.equal(await (await fetch(`${host.url}/api/health`)).text(), "ok");
    const response = await fetch(
      `${host.url}/api/provider-proxy?${new URLSearchParams({ url: provider })}`,
      { headers: { "x-swarmex-proxy": "1" } },
    );
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "provider answer");
    assert.deepEqual(logs, []);
    await host.stop();
    await host.stop();
  },
);

test("the API host rejects unrecognized Host headers before serving mounted routes", async (t) => {
  const host = await startApiHost({
    config: { allowedHosts: [] },
    port: 0,
    hostname: "127.0.0.1",
  });
  t.after(() => host.stop());

  const port = new URL(host.url).port;
  const requestWithHost = async (path: string, hostname: string) => {
    const [response] = await once(
      get(`${host.url}${path}`, { headers: { host: `${hostname}:${port}` } }),
      "response",
    );
    return { status: response.statusCode, body: await text(response) };
  };

  assert.deepEqual(await requestWithHost("/api/health", "LOCALHOST"), {
    status: 200,
    body: "ok",
  });
  for (const path of ["/api/health", "/api/provider-proxy"]) {
    const denied = await requestWithHost(path, "unexpected.example");
    assert.equal(denied.status, 403);
    assert.deepEqual(JSON.parse(denied.body), {
      error: { message: "Use the local API address." },
    });
  }
});

test("the API host fails rather than changing the port assigned by the dev launcher", async (t) => {
  const blocker = createServer();
  blocker.listen(0, "127.0.0.1");
  await once(blocker, "listening");
  t.after(() => blocker.close());
  const { port } = blocker.address() as AddressInfo;

  await assert.rejects(
    startApiHost({ config: { allowedHosts: [] }, port, hostname: "127.0.0.1" }),
    { code: "EADDRINUSE" },
  );
});

test(
  "the API executable starts without a config file and still serves health",
  { timeout: 10_000 },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "swarmex-host-noconfig-"));
    let stopChild = async () => {};
    t.after(async () => {
      await stopChild();
      await rm(directory, { recursive: true, force: true });
    });
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        fileURLToPath(new URL("../src/server.ts", import.meta.url)),
      ],
      {
        env: {
          ...process.env,
          SWARMEX_API_CONFIG: join(directory, "missing.json"),
          PORT: "0",
          HOST: "127.0.0.1",
        },
        // Resolve `tsx` from the api package, wherever the suite was invoked from.
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const exited = once(child, "exit");
    stopChild = async () => {
      if (child.exitCode === null && child.signalCode === null)
        child.kill("SIGKILL");
      await exited;
    };
    let output = "";
    let errors = "";
    const ready = completion();
    child.stdout.on("data", (chunk) => {
      output += chunk;
      if (output.includes("Swarmex API listening on ")) ready.resolve();
    });
    child.stderr.on("data", (chunk) => {
      errors += chunk;
    });
    await Promise.race([
      ready.promise,
      exited.then(() => {
        throw new Error(`Host exited without a config file: ${errors}`);
      }),
    ]);
    assert.match(output, /No API config at .*missing\.json/);
    const url = output.match(/Swarmex API listening on (http:\/\/\S+)/)?.[1];
    assert.ok(url, output);
    assert.equal(await (await fetch(`${url}/api/health`)).text(), "ok");
    // Without a config there is no allowlist, so the provider proxy denies.
    const denied = await fetch(
      `${url}/api/provider-proxy?${new URLSearchParams({ url: "https://api.openai.com/v1/models" })}`,
      { headers: { "x-swarmex-proxy": "1" } },
    );
    assert.equal(denied.status, 403);
    assert.match(await denied.text(), /not allowed by config/);
  },
);

test("invalid News config and an inaccessible SQLite file fail host startup clearly", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "swarmex-host-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const validSource = {
    url: "http://127.0.0.1:1/rss",
    displayName: "Observatory",
    pollIntervalMs: 60_000,
  };
  const valid = {
    databasePath: join(directory, "news.sqlite"),
    sources: [validSource],
  };
  for (const news of [
    null,
    false,
    {},
    { ...valid, databasePath: " " },
    { ...valid, sources: [] },
    { ...valid, sources: [{ ...validSource, url: "not a URL" }] },
    { ...valid, sources: [{ ...validSource, url: "file:///feed.xml" }] },
    { ...valid, sources: [{ ...validSource, displayName: "" }] },
    ...[0, -1, 1.5, 2_147_483_648, "1000"].map((pollIntervalMs) => ({
      ...valid,
      sources: [{ ...validSource, pollIntervalMs }],
    })),
  ]) {
    await assert.rejects(
      startApiHost({
        config: { allowedHosts: [], news },
        port: 0,
        hostname: "127.0.0.1",
      }),
      /Invalid API config at \/news/,
    );
  }
  await assert.rejects(
    startApiHost({
      config: {
        allowedHosts: [],
        news: {
          ...valid,
          databasePath: join(directory, "missing", "news.sqlite"),
        },
      },
      port: 0,
      hostname: "127.0.0.1",
    }),
    /Could not open News SQLite database.*news\.sqlite/,
  );
});

test(
  "the News-enabled host logs the first new batch but does not replay preseeded News Items",
  { timeout: 5_000 },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "swarmex-host-"));
    let stopHost = async () => {};
    let includeNewItems = false;
    const upstream = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/rss+xml" });
      response.end(`<?xml version="1.0"?>
      <rss version="2.0"><channel>
        <title>Publisher name is not the configured display name</title>
        <link>https://example.com</link><description>Host fixture</description>
        <item><guid>existing</guid><title>Previously stored</title></item>
        ${
          includeNewItems
            ? `
          <item><guid>new-1</guid><title>New morning report</title></item>
          <item><guid>new-2</guid><title>New evening report</title></item>
        `
            : ""
        }
      </channel></rss>`);
    });
    t.after(async () => {
      await stopHost();
      upstream.closeAllConnections();
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
      await rm(directory, { recursive: true, force: true });
    });
    upstream.listen(0, "127.0.0.1");
    await once(upstream, "listening");
    const config = {
      allowedHosts: [],
      news: {
        databasePath: join(directory, "news.sqlite"),
        sources: [
          {
            url: `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/rss`,
            displayName: "Local Observatory",
            pollIntervalMs: 60_000,
          },
        ],
      },
    };
    const seeded = completion();
    const seed = await startApiHost({
      config,
      port: 0,
      hostname: "127.0.0.1",
      newsStartupDelayMs: 0,
      logger: { log: () => seeded.resolve(), error: assert.fail },
    });
    stopHost = () => seed.stop();
    await seeded.promise;
    await seed.stop();

    includeNewItems = true;
    const logs: unknown[][] = [];
    const logged = completion();
    const host = await startApiHost({
      config,
      port: 0,
      hostname: "127.0.0.1",
      newsStartupDelayMs: 0,
      logger: {
        log: (...args) => {
          logs.push(args);
          if (logs.length >= 2) logged.resolve();
        },
        error: assert.fail,
      },
    });
    stopHost = () => host.stop();
    await logged.promise;
    assert.deepEqual(logs, [
      ["[News] Local Observatory: New morning report"],
      ["[News] Local Observatory: New evening report"],
    ]);
    assert.equal(await (await fetch(`${host.url}/api/health`)).text(), "ok");
    await host.stop();
  },
);

test(
  "two News Sources ingest independently and log under their own display names",
  { timeout: 5_000 },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "swarmex-host-multi-"));
    let stopHost = async () => {};
    const feeds = [
      { displayName: "BBC News", title: "General report" },
      { displayName: "CoinDesk", title: "Crypto report" },
    ];
    const upstreams = feeds.map(({ title }) => {
      const server = createServer((_request, response) => {
        response.writeHead(200, { "content-type": "application/rss+xml" });
        response.end(`<rss version="2.0"><channel>
          <title>Fixture</title><link>https://example.com</link><description>Fixture</description>
          <item><guid>${title}</guid><title>${title}</title></item>
        </channel></rss>`);
      });
      return server;
    });
    t.after(async () => {
      await stopHost();
      for (const upstream of upstreams) {
        upstream.closeAllConnections();
        await new Promise<void>((resolve) => upstream.close(() => resolve()));
      }
      await rm(directory, { recursive: true, force: true });
    });
    for (const upstream of upstreams) {
      upstream.listen(0, "127.0.0.1");
      await once(upstream, "listening");
    }
    const logs: string[] = [];
    const logged = completion();
    const host = await startApiHost({
      config: {
        allowedHosts: [],
        news: {
          databasePath: join(directory, "news.sqlite"),
          sources: upstreams.map((upstream, index) => ({
            url: `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/rss`,
            displayName: feeds[index].displayName,
            pollIntervalMs: 60_000,
          })),
        },
      },
      port: 0,
      hostname: "127.0.0.1",
      newsStartupDelayMs: 0,
      logger: {
        log: (line: string) => {
          logs.push(line);
          if (logs.length >= feeds.length) logged.resolve();
        },
        error: assert.fail,
      },
    });
    stopHost = () => host.stop();
    await logged.promise;
    assert.deepEqual(logs.sort(), [
      "[News] BBC News: General report",
      "[News] CoinDesk: Crypto report",
    ]);
    assert.equal(await (await fetch(`${host.url}/api/health`)).text(), "ok");
    await host.stop();
  },
);

test(
  "a failed log leaves the batch cursor unchanged for the next News wake-up",
  { timeout: 5_000 },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "swarmex-host-retry-"));
    let failed = false;
    let stopHost = async () => {};
    const upstream = createServer((_request, response) => {
      response.end(`<rss version="2.0"><channel>
        <title>Fixture</title><link>https://example.com</link><description>Fixture</description>
        <item><guid>a</guid><title>First</title></item>
        <item><guid>b</guid><title>Second</title></item>
        ${failed ? "<item><guid>c</guid><title>Third</title></item>" : ""}
      </channel></rss>`);
    });
    t.after(async () => {
      await stopHost();
      upstream.closeAllConnections();
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
      await rm(directory, { recursive: true, force: true });
    });
    upstream.listen(0, "127.0.0.1");
    await once(upstream, "listening");
    const logs: string[] = [];
    const errors: unknown[][] = [];
    const logged = completion();
    const host = await startApiHost({
      config: {
        allowedHosts: [],
        news: {
          databasePath: join(directory, "news.sqlite"),
          sources: [
            {
              url: `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/rss`,
              displayName: "Retry Source",
              pollIntervalMs: 10,
            },
          ],
        },
      },
      port: 0,
      hostname: "127.0.0.1",
      newsStartupDelayMs: 0,
      logger: {
        log: (line: string) => {
          if (line === "[News] Retry Source: Second" && !failed) {
            failed = true;
            throw new Error("Console unavailable");
          }
          logs.push(line);
          if (line === "[News] Retry Source: Third") logged.resolve();
        },
        error: (...args) => {
          errors.push(args);
        },
      },
    });
    stopHost = () => host.stop();
    await logged.promise;
    await host.stop();
    assert.deepEqual(logs, [
      "[News] Retry Source: First",
      "[News] Retry Source: First",
      "[News] Retry Source: Second",
      "[News] Retry Source: Third",
    ]);
    assert.equal(errors.length, 1);
    assert.equal(errors[0][0], "Could not log News Items.");
    assert.match(String(errors[0][1]), /Console unavailable/);
  },
);

test("the API delays its first News poll for 60 seconds and cancels it on shutdown", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const poll = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 204 }),
  );
  const start = () =>
    startApiHost({
      config: {
        allowedHosts: [],
        news: {
          databasePath: ":memory:",
          sources: [
            {
              url: "https://example.com/rss",
              displayName: "Example Wire",
              pollIntervalMs: 60_000,
            },
          ],
        },
      },
      port: 0,
      hostname: "127.0.0.1",
    });

  const host = await start();
  t.after(host.stop);
  t.mock.timers.tick(59_999);
  assert.equal(poll.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(poll.mock.callCount(), 1);
  await host.stop();

  const stoppedEarly = await start();
  await stoppedEarly.stop();
  t.mock.timers.tick(60_000);
  assert.equal(poll.mock.callCount(), 1);
});

test(
  "the API executable serves health and exits cleanly on SIGTERM before News polling starts",
  {
    timeout: 10_000,
    // Windows has no signal delivery: child.kill("SIGTERM") terminates the child
    // unconditionally, so the handler never runs. POSIX CI still covers this.
    skip:
      process.platform === "win32"
        ? "Windows cannot deliver SIGTERM to the handler."
        : false,
  },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), "swarmex-host-process-"));
    let stopChild = async () => {};
    let polls = 0;
    const upstream = createServer((_request, response) => {
      polls += 1;
      response.writeHead(204).end();
    });
    t.after(async () => {
      await stopChild();
      upstream.closeAllConnections();
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
      await rm(directory, { recursive: true, force: true });
    });
    upstream.listen(0, "127.0.0.1");
    await once(upstream, "listening");
    const configPath = join(directory, "config.json");
    await writeFile(
      configPath,
      JSON.stringify({
        allowedHosts: [],
        news: {
          databasePath: join(directory, "news.sqlite"),
          sources: [
            {
              url: `http://127.0.0.1:${(upstream.address() as AddressInfo).port}/rss`,
              displayName: "CLI Source",
              pollIntervalMs: 60_000,
            },
          ],
        },
      }),
    );
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        fileURLToPath(new URL("../src/server.ts", import.meta.url)),
      ],
      {
        env: {
          ...process.env,
          SWARMEX_API_CONFIG: configPath,
          PORT: "0",
          HOST: "127.0.0.1",
        },
        // Resolve `tsx` from the api package, wherever the suite was invoked from.
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const exited = once(child, "exit");
    stopChild = async () => {
      if (child.exitCode === null && child.signalCode === null)
        child.kill("SIGKILL");
      await exited;
    };
    let output = "";
    let errors = "";
    const ready = completion();
    child.stdout.on("data", (chunk) => {
      output += chunk;
      if (output.includes("Swarmex API listening on ")) ready.resolve();
    });
    child.stderr.on("data", (chunk) => {
      errors += chunk;
    });
    await Promise.race([
      ready.promise,
      exited.then(() => {
        throw new Error(`Host exited before listening: ${errors}`);
      }),
    ]);
    const url = output.match(
      /Swarmex API listening on (http:\/\/127\.0\.0\.1:\d+)/,
    )?.[1];
    assert.ok(url, output);
    assert.equal(await (await fetch(`${url}/api/health`)).text(), "ok");
    child.kill("SIGTERM");
    const [code, signal] = await exited;
    assert.equal(code, 0, errors);
    assert.equal(signal, null);
    assert.equal(polls, 0);
  },
);
