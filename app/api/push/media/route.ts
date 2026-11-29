import { NextRequest, NextResponse } from 'next/server';
import { getMatrixHub } from '@/lib/server/matrix-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const hub = getMatrixHub();
  if (!hub.verifyPushAuth(req)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: Bearer token invalid or missing' },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const result = hub.pushMedia(body);
    return NextResponse.json({
      ok: true,
      media: result.media,
      pendingCommands: result.pendingCommands,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid media JSON payload' },
      { status: 400 }
    );
  }
}
