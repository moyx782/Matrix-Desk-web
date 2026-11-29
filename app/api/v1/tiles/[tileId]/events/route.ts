import { NextRequest, NextResponse } from 'next/server';
import { getMatrixHub } from '@/lib/server/matrix-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ tileId: string }> }
) {
  const hub = getMatrixHub();
  if (!hub.verifyPushAuth(req)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: Bearer token invalid or missing' },
      { status: 401 }
    );
  }

  try {
    const { tileId } = await context.params;
    const body = (await req.json()) as Record<string, unknown> | unknown[];
    const res = hub.appendTileEvents(tileId, body);
    return NextResponse.json({
      ok: true,
      appended: res.count,
      onlineScreens: hub.getOnlineScreensCount(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid events JSON payload' },
      { status: 400 }
    );
  }
}
