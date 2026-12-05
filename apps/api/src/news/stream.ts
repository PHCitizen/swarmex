import type { AppEvent } from "../app-event";

const encoder = new TextEncoder();
const heartbeatMs = 15_000;

/**
 * Server-sent events for committed News Items. The stream carries only live
 * `news:item` events; it does not replay stored rows, so a browser refresh
 * starts a fresh city with no historical deliveries.
 */
export function createNewsStream(
  events: Pick<AppEvent, "addEventListener">,
  signal: AbortSignal,
): Response {
  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    if (heartbeat) clearInterval(heartbeat);
    unsubscribe?.();
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (payload: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`),
          );
        } catch {
          close();
        }
      };
      const stop = () => {
        if (closed) return;
        close();
        try {
          controller.close();
        } catch {
          // The stream may already be closed by the consumer.
        }
      };
      unsubscribe = events.addEventListener("news:item", send);
      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": keep-alive\n\n"));
        } catch {
          close();
        }
      }, heartbeatMs);
      if (signal.aborted) stop();
      else signal.addEventListener("abort", stop, { once: true });
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-store",
      "Content-Type": "text/event-stream",
      "X-Content-Type-Options": "nosniff",
      "X-Accel-Buffering": "no",
    },
  });
}
