import { NextRequest } from 'next/server';
import { getMatrixHub } from '@/lib/server/matrix-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const hub = getMatrixHub();
  const clientId = `scr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const cleanup = () => {
        if (heartbeat) {
          clearInterval(heartbeat);
          heartbeat = null;
        }
        hub.removeClient(clientId);
      };

      hub.addClient({
        id: clientId,
        send: (chunk) => controller.enqueue(chunk),
        close: () => {
          cleanup();
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        },
      });

      // Immediately push initial full state snapshot
      controller.enqueue(hub.formatSseEvent('init', hub.getInitialPayload()));

      // Keep-alive comment every 15s for proxies & mobile Safari/Chrome
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: keepalive ${Date.now()}\n\n`));
        } catch {
          cleanup();
        }
      }, 15000);

      req.signal.addEventListener('abort', () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // Ignore close error
        }
      });
    },
    cancel() {
      if (heartbeat) {
        clearInterval(heartbeat);
        heartbeat = null;
      }
      hub.removeClient(clientId);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
