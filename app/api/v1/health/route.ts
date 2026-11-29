import { NextResponse } from 'next/server';
import { getMatrixHub } from '@/lib/server/matrix-hub';
import { TILE_CATALOG_LIST } from '@/lib/matrix-logic';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const hub = getMatrixHub();
  const payload = hub.getInitialPayload();
  const activeScene =
    payload.store.scenes.find((s) => s.id === payload.store.activeGlobalSceneId) ||
    payload.store.scenes[0];

  return NextResponse.json({
    ok: true,
    service: 'Matrix-Desk Web Host',
    version: '2.0.0',
    onlineScreens: payload.onlineScreens,
    hostLanIps: payload.hostHints,
    authRequired: payload.authRequired,
    activeSceneId: activeScene.id,
    grid: { cols: activeScene.cols, rows: activeScene.rows, gapPx: 1 },
    slots: activeScene.slots.map((s) => ({
      id: s.id,
      type: s.type,
      x: s.x,
      y: s.y,
      w: s.w,
      h: s.h,
      alert: s.alert,
      hasData: s.data !== null,
    })),
    telemetrySummary: payload.telemetry.current,
    nowPlayingSummary: {
      title: payload.media.title,
      artist: payload.media.artist,
      isPlaying: payload.media.isPlaying,
    },
    registeredTilesCount: TILE_CATALOG_LIST.length,
  });
}
