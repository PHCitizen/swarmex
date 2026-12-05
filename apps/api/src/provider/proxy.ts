import { Elysia } from "elysia";
import type { AppEvent } from "../app-event";
import { failure, securityHeaders } from "../http-response";
import { createNewsStream } from "../news/stream";
import { type AllowedHosts, createAllowlist } from "./allowlist";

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

export function createApi({
  allowedHosts,
  events,
}: {
  allowedHosts: AllowedHosts;
  events: Pick<AppEvent, "addEventListener">;
}) {
  const isAllowed = createAllowlist(allowedHosts);

  const proxy = async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "POST") {
      return failure(405, "Only GET and POST are supported.");
    }

    // Cross-origin browser requests would need a preflight, which is never granted.
    if (
      request.headers.get("x-swarmex-proxy") !== "1" ||
      (request.headers.get("sec-fetch-site") &&
        request.headers.get("sec-fetch-site") !== "same-origin")
    ) {
      return failure(403, "Use the same-origin provider proxy.");
    }

    let target: URL;
    try {
      target = new URL(url.searchParams.get("url") ?? "");
    } catch {
      return failure(400, "Expected an absolute provider URL.");
    }
    if (!isAllowed(target)) {
      return failure(403, "Provider origin is not allowed by config.");
    }

    const headers = new Headers();
    for (const name of requestHeaders) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }

    const controller = new AbortController();
    const abort = () => controller.abort();
    request.signal.addEventListener("abort", abort, { once: true });

    try {
      const upstream = await fetch(target, {
        method: request.method,
        headers,
        body:
          request.method === "POST" ? await request.arrayBuffer() : undefined,
        redirect: "manual",
        signal: controller.signal,
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        await upstream.body?.cancel();
        return failure(
          502,
          "Provider redirects are not followed. Configure the final URL.",
        );
      }

      const contentType = upstream.headers
        .get("content-type")
        ?.split(";", 1)[0]
        .trim()
        .toLowerCase();

      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          ...securityHeaders,
          "Content-Type": responseTypes.has(contentType ?? "")
            ? (contentType ?? "text/plain; charset=utf-8")
            : "text/plain; charset=utf-8",
        },
      });
    } catch {
      return failure(502, "Could not reach the provider.");
    } finally {
      request.signal.removeEventListener("abort", abort);
    }
  };

  return new Elysia()
    .get("/api/health", () => "ok")
    .get("/api/news/events", ({ request }) =>
      createNewsStream(events, request.signal),
    )
    .all("/api/provider-proxy", proxy, { parse: "none" });
}
