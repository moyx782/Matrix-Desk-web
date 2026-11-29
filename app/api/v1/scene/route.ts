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
  const store = hub.getStore();
  const active =
    store.scenes.find((s) => s.id === store.activeGlobalSceneId) || store.scenes[0];
  return NextResponse.json({
    ok: true,
    scene: active,
    features: store.features,
  });
}

export async function PUT(req: NextRequest) {
  const hub = getMatrixHub();
  if (!hub.verifyPushAuth(req)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized: Bearer token invalid or missing' },
      { status: 401 }
    );
  }
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const store = hub.getStore();
    if (Array.isArray(body.slots)) {
      const targetId = typeof body.id === 'string' ? body.id : store.activeGlobalSceneId;
      const exists = store.scenes.some((s) => s.id === targetId);
      const nextScenes: unknown[] = exists
        ? store.scenes.map((s) => (s.id === targetId ? { ...s, ...body } : s))
        : [...store.scenes, body];
      const updated = hub.updateStore({
        scenes: nextScenes,
        activeGlobalSceneId: targetId,
      });
      return NextResponse.json({ ok: true, store: updated });
    }
    const updated = hub.updateStore(body);
    return NextResponse.json({ ok: true, store: updated });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid scene JSON payload' },
      { status: 400 }
    );
  }
}
