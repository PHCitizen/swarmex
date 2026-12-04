import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createAllowlist } from "./allowlist.mjs";

const requestHeaders = [
  "accept",
  "authorization",
  "chatgpt-account-id",
  "content-type",
  "openai-beta",
  "openai-organization",
  "openai-project",
  "originator",
  "session-id",
  "x-client-request-id",
];
const responseTypes = new Set([
  "application/json",
  "text/event-stream",
  "text/plain",
]);

export function createProxy(config) {
  const isAllowed = createAllowlist(config);
  return createServer(async (req, res) => {
    // Responses share the app's origin. Never serve upstream executable content or cookies.
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const fail = (status, message) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message } }));
    };

    if (req.headers.host !== `127.0.0.1:${req.socket.localPort}`)
      return fail(403, "Use the local proxy address.");
    const request = URL.parse(req.url, "http://127.0.0.1");
    if (request?.pathname !== "/api/provider-proxy")
      return fail(404, "Not found.");
    if (req.method !== "GET" && req.method !== "POST")
      return fail(405, "Only GET and POST are supported.");
    // Non-browser clients can set this header, but cross-origin browser requests require a preflight we do not grant.
    if (
      req.headers["x-swarmex-proxy"] !== "1" ||
      (req.headers["sec-fetch-site"] &&
        req.headers["sec-fetch-site"] !== "same-origin")
    ) {
      return fail(403, "Use the same-origin provider proxy.");
    }

    const target = URL.parse(request.searchParams.get("url") ?? "");
    if (!target) return fail(400, "Expected an absolute provider URL.");
    if (!isAllowed(target))
      return fail(403, "Provider origin is not allowed by config.json.");

    const headers = new Headers();
    for (const name of requestHeaders) {
      const value = req.headers[name];
      if (typeof value === "string") headers.set(name, value);
    }
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    try {
      const upstream = await fetch(target, {
        method: req.method,
        headers,
        body: req.method === "POST" ? req : undefined,
        duplex: "half",
        redirect: "manual",
        signal: controller.signal,
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        await upstream.body?.cancel();
        return fail(
          502,
          "Provider redirects are not followed. Configure the final URL.",
        );
      }
      const contentType = upstream.headers
        .get("content-type")
        ?.split(";", 1)[0]
        .trim()
        .toLowerCase();
      res.writeHead(upstream.status, {
        "Content-Type": responseTypes.has(contentType)
          ? contentType
          : "text/plain; charset=utf-8",
      });
      if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res);
      else res.end();
    } catch {
      if (res.destroyed) return;
      if (res.headersSent) res.destroy();
      else fail(502, "Could not reach the provider.");
    }
  });
}
