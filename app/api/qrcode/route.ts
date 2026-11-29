import { NextRequest } from 'next/server';
import QRCode from 'qrcode';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const rawUrl =
    req.nextUrl.searchParams.get('url') || 'http://192.168.1.100:3000';
  let targetUrl = 'http://192.168.1.100:3000';

  try {
    const parsed = new URL(rawUrl.slice(0, 300));
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      targetUrl = parsed.toString();
    }
  } catch {
    // Keep safe default URL
  }

  try {
    const svg = await QRCode.toString(targetUrl, {
      type: 'svg',
      margin: 1,
      width: 176,
      color: {
        dark: '#f4f4f5',
        light: '#141417',
      },
    });

    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 176 176"><rect width="176" height="176" fill="#141417"/><text x="88" y="92" text-anchor="middle" fill="#a1a1aa" font-family="monospace" font-size="12">QR READY</text></svg>`;
    return new Response(fallbackSvg, {
      headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
    });
  }
}
