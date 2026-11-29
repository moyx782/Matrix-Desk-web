import { NextResponse } from 'next/server';
import { TILE_CATALOG_LIST } from '@/lib/matrix-logic';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({
    ok: true,
    name: 'Matrix-Desk Web // Runtime Self-Describing API Docs',
    architecture: '12x8 Zero-Radius 1px Hairline Multi-Screen LAN Host',
    endpoints: [
      { method: 'GET', path: '/api/stream', desc: 'SSE multi-screen real-time event stream' },
      { method: 'GET', path: '/api/v1/health', desc: 'Host health, LAN IP hints & slot status' },
      { method: 'GET', path: '/api/v1/docs', desc: 'Registered TileRegistry schemas & REST contracts' },
      { method: 'POST', path: '/api/v1/tiles/{tileId}/data', desc: 'Push JSON payload & alert state to any slot' },
      { method: 'POST', path: '/api/v1/tiles/{tileId}/events', desc: 'Append real-time log entries to event_stream slot' },
      { method: 'GET / PUT', path: '/api/v1/scene', desc: 'Export or hot-update declarative N×M scene JSON' },
      { method: 'GET / PUT', path: '/api/scenes', desc: 'Read or persist full multi-scene & task matrix store' },
      { method: 'POST', path: '/api/push/telemetry', desc: 'Push host CPU, memory, temp, GPU & network rates' },
      { method: 'POST', path: '/api/push/media', desc: 'Push current media track, cover & progress; returns pendingCommands' },
      { method: 'GET / POST', path: '/api/control/media', desc: 'Dispatch or poll reverse playback commands' },
      { method: 'GET', path: '/api/bridge/linux-mpris.sh', desc: 'Download Linux MPRIS2 playerctl sync & reverse control script' },
      { method: 'GET', path: '/api/bridge/windows-smtc.ps1', desc: 'Download Windows SMTC PowerShell sync script' },
    ],
    tileRegistry: TILE_CATALOG_LIST,
  });
}
