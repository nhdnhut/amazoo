import { NextRequest } from 'next/server';
import { handleApiError, requirePermission } from '@/server/auth/guards';
import { getRealtimeEmitter, type RealtimeBroadcastEvent } from '@/server/services/realtime.service';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requirePermission('dashboard:view');
  } catch (err) {
    return handleApiError(err);
  }

  const encoder = new TextEncoder();
  const emitter = getRealtimeEmitter();

  const stream = new ReadableStream({
    start(controller) {
      const send = (eventName: string, payload: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`)
        );
      };

      send('connected', { status: 'LIVE', serverTime: new Date().toISOString() });

      const onEvent = (ev: RealtimeBroadcastEvent) => {
        send('admin_event', ev);
      };
      emitter.on('admin_event', onEvent);

      const heartbeat = setInterval(() => {
        try {
          send('heartbeat', { serverTime: new Date().toISOString() });
        } catch {
          clearInterval(heartbeat);
        }
      }, 15_000);

      req.signal.addEventListener('abort', () => {
        emitter.off('admin_event', onEvent);
        clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
