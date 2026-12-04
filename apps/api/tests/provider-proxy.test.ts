import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { type TestContext, test } from "node:test";
import { createAllowlist } from "../src/provider-allowlist";
import { createApi } from "../src/provider-proxy";

test("config validates exact origins, independently of path and query", () => {
  const isAllowed = createAllowlist({
    allowedHosts: [{ protocol: "https", host: "www.google.com" }],
  });
  for (const url of [
    "https://www.google.com/",
    "https://www.google.com/search?q=pi",
  ]) {
    assert.equal(isAllowed(new URL(url)), true);
  }
  for (const url of [
    "https://google.com/",
    "http://www.google.com/",
    "https://www.google.com:8443/",
    "https://www.google.com.example/",
    "https://www.google.com@google.com/",
    "https://user@www.google.com/",
    "blob:https://www.google.com/id",
  ]) {
    assert.equal(isAllowed(new URL(url)), false, url);
  }
  for (const config of [
    {},
    ...[
      { protocol: "ftp", host: "www.google.com" },
      { protocol: "https", host: "www.google.com/path" },
      { protocol: "https", host: "www.google.com:99999" },
      { protocol: "https", host: "*.google.com" },
    ].map((entry) => ({ allowedHosts: [entry] })),
  ]) {
    assert.throws(() => createAllowlist(config));
  }
});

async function listenUpstream(
  t: TestContext,
  server: ReturnType<typeof createServer>,
): Promise<string> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

type NativeServer = {
  listening: boolean;
  on: (event: string, listener: () => void) => void;
  address: () => AddressInfo;
  close: (callback: () => void) => void;
  closeAllConnections?: () => void;
};

async function listenApi(t: TestContext, config: unknown): Promise<string> {
  const allowedHosts = new Set<string>();
  const app = createApi({ config, allowedHosts });
  const server = await new Promise<NativeServer>((resolve, reject) => {
    app.listen({ port: 0, hostname: "127.0.0.1" }, (info) => {
      const native = (info as unknown as { node?: { server?: NativeServer } })
        .node?.server;
      if (!native) {
        reject(new Error("Expected a Node server."));
        return;
      }
      const ready = () => resolve(native);
      if (native.listening) ready();
      else native.on("listening", ready);
    });
  });

  const address = server.address();
  allowedHosts.add(`127.0.0.1:${address.port}`);
  allowedHosts.add(`localhost:${address.port}`);

  t.after(
    () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  );
  return `http://127.0.0.1:${address.port}`;
}

function request(api: string, target: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("x-swarmex-proxy", "1");
  return fetch(
    `${api}/api/provider-proxy?${new URLSearchParams({ url: target })}`,
    { ...init, headers, signal: AbortSignal.timeout(3_000) },
  );
}

test("forwards a provider request and streams SSE before upstream finishes", async (t) => {
  let finish!: () => void;
  let received: Record<string, unknown> | undefined;
  const upstream = await listenUpstream(
    t,
    createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      received = {
        url: req.url,
        method: req.method,
        auth: req.headers.authorization,
        account: req.headers["chatgpt-account-id"],
        cookie: req.headers.cookie,
        body,
      };
      finish = () => res.end("data: done\n\n");
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Set-Cookie": "test=1",
      });
      res.write("data: first\n\n");
    }),
  );
  const api = await listenApi(t, {
    allowedHosts: [{ protocol: "http", host: new URL(upstream).host }],
  });

  const response = await request(
    api,
    `${upstream}/v1/chat/completions?mode=test`,
    {
      method: "POST",
      headers: {
        authorization: "Bearer test-key",
        "chatgpt-account-id": "test-account",
        "content-type": "application/json",
        cookie: "private=1",
      },
      body: '{"stream":true}',
    },
  );

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/event-stream");
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(received, {
    url: "/v1/chat/completions?mode=test",
    method: "POST",
    auth: "Bearer test-key",
    account: "test-account",
    cookie: undefined,
    body: '{"stream":true}',
  });

  const reader = response.body
    ?.pipeThrough(new TextDecoderStream())
    .getReader();
  assert.ok(reader);
  assert.equal((await reader.read()).value, "data: first\n\n");
  finish();
  assert.equal((await reader.read()).value, "data: done\n\n");
  assert.equal((await reader.read()).done, true);
});

test("denies unlisted origins, browser cross-origin requests, methods, and redirects", async (t) => {
  let deniedHits = 0;
  const denied = await listenUpstream(
    t,
    createServer((_req, res) => {
      deniedHits += 1;
      res.end("unexpected");
    }),
  );
  let allowedHits = 0;
  const allowed = await listenUpstream(
    t,
    createServer((_req, res) => {
      allowedHits += 1;
      res.writeHead(302, { Location: `${denied}/redirected` }).end();
    }),
  );
  const api = await listenApi(t, {
    allowedHosts: [{ protocol: "http", host: new URL(allowed).host }],
  });

  assert.equal((await request(api, denied)).status, 403);
  assert.equal(
    (
      await request(api, allowed, {
        headers: { "sec-fetch-site": "cross-site" },
      })
    ).status,
    403,
  );
  assert.equal(
    (await request(api, allowed, { method: "OPTIONS" })).status,
    405,
  );

  const redirect = await request(api, allowed, {
    headers: { authorization: "Bearer test" },
  });
  assert.equal(redirect.status, 502);
  assert.equal(redirect.headers.get("location"), null);
  assert.equal(allowedHits, 1);
  assert.equal(deniedHits, 0);
});
