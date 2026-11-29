import { NextRequest, NextResponse } from 'next/server';
import { getMatrixHub } from '@/lib/server/matrix-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const hub = getMatrixHub();
  if (!hub.verifyPushAuth(req)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: Bearer token invalid or missing' },
      { status: 401 }
    );
  }

  const ackParam = req.nextUrl.searchParams.get('ack');
  const ack = ackParam !== 'false' && ackParam !== '0';
  const commands = hub.pullPendingCommands(ack);
  return NextResponse.json({
    ok: true,
    commands,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const hub = getMatrixHub();
    const result = hub.dispatchMediaCommand(body);
    return NextResponse.json({
      ok: true,
      command: result.command,
      media: result.media,
      queueLength: result.pendingCommands.length,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid media control payload' },
      { status: 400 }
    );
  }
}
