import { node } from "@elysiajs/node";
import { Elysia } from "elysia";
import { createAllowlist } from "./provider-allowlist";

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

const securityHeaders = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "sandbox; default-src 'none'",
  "X-Content-Type-Options": "nosniff",
};

export type ApiOptions = Readonly<{
  config: unknown;
  allowedHosts: ReadonlySet<string>;
}>;

function failure(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: {
      ...securityHeaders,
      "Content-Type": "application/json",
    },
  });
}

export function createApi({ config, allowedHosts }: ApiOptions) {
  const isAllowed = createAllowlist(config);

  const proxy = async ({ request }: { request: Request }) => {
    const host = request.headers.get("host")?.toLowerCase() ?? "";
    if (!allowedHosts.has(host)) {
      return failure(403, "Use the local API address.");
    }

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

  return new Elysia({ adapter: node() })
    .get("/api/health", () => "ok")
    .all("/api/provider-proxy", proxy, { parse: "none" });
}
