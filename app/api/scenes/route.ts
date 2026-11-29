import { NextRequest, NextResponse } from 'next/server';
import { getMatrixHub } from '@/lib/server/matrix-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const hub = getMatrixHub();
  return NextResponse.json(hub.getInitialPayload());
}

export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const hub = getMatrixHub();
    const store = hub.updateStore(body);
    return NextResponse.json({
      ok: true,
      store,
      onlineScreens: hub.getOnlineScreensCount(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: '无效的场景配置 JSON 数据' },
      { status: 400 }
    );
  }
}
