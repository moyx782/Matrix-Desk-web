import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ script: string }> }
) {
  const { script } = await context.params;
  const origin = req.nextUrl.origin;

  if (script === 'linux-mpris.sh') {
    const sh = `#!/usr/bin/env bash
# Matrix-Desk Web — Linux MPRIS2 (playerctl) Real-Time Media & Telemetry Bridge
HOST_URL="\${MATRIX_URL:-${origin}}"
AUTH_HEADER=""
if [ -n "\${MATRIX_PUSH_TOKEN:-}" ]; then
  AUTH_HEADER="-H Authorization:\\ Bearer\\ \${MATRIX_PUSH_TOKEN}"
fi

echo "[Matrix-Desk] Bridging playerctl MPRIS2 -> \${HOST_URL}"
while true; do
  STATUS=$(playerctl status 2>/dev/null || echo "Stopped")
  PLAYING="false"
  [ "$STATUS" = "Playing" ] && PLAYING="true"
  TITLE=$(playerctl metadata xesam:title 2>/dev/null || echo "Idle Session")
  ARTIST=$(playerctl metadata xesam:artist 2>/dev/null || echo "Linux MPRIS2")
  ALBUM=$(playerctl metadata xesam:album 2>/dev/null || echo "")
  POS=$(playerctl position 2>/dev/null | awk '{printf "%d", $1}' || echo 0)
  LEN=$(playerctl metadata mpris:length 2>/dev/null | awk '{printf "%d", $1/1000000}' || echo 180)

  RESP=$(curl -s -X POST "\${HOST_URL}/api/push/media" \\
    -H "Content-Type: application/json" \${AUTH_HEADER} \\
    -d "{\\"title\\":\\"\${TITLE}\\",\\"artist\\":\\"\${ARTIST}\\",\\"album\\":\\"\${ALBUM}\\",\\"positionSec\\":\${POS:-0},\\"durationSec\\":\${LEN:-180},\\"isPlaying\\":\${PLAYING},\\"sourcePlatform\\":\\"LINUX-MPRIS\\",\\"ackCommands\\":true}")

  if echo "$RESP" | grep -q '"action":"toggle"'; then playerctl play-pause; fi
  if echo "$RESP" | grep -q '"action":"next"'; then playerctl next; fi
  if echo "$RESP" | grep -q '"action":"prev"'; then playerctl previous; fi
  sleep 1.5
done
`;
    return new NextResponse(sh, {
      headers: {
        'Content-Type': 'text/x-shellscript; charset=utf-8',
        'Content-Disposition': 'attachment; filename="linux-mpris.sh"',
      },
    });
  }

  if (script === 'windows-smtc.ps1') {
    const ps1 = `# Matrix-Desk Web — Windows 10/11 Host Telemetry & Media Push Bridge (PowerShell)
$HostUrl = if ($env:MATRIX_URL) { $env:MATRIX_URL } else { "${origin}" }
Write-Host "[Matrix-Desk] Starting Windows Telemetry Push -> $HostUrl"

while ($true) {
  $cpu = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
  $os = Get-CimInstance Win32_OperatingSystem
  $memTotalGb = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
  $memUsedGb = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB, 1)
  $memPct = [math]::Round(($memUsedGb / $memTotalGb) * 100, 1)

  $payload = @{
    hostname = $env:COMPUTERNAME
    cpu = $cpu
    memory = $memPct
    memoryUsedGb = $memUsedGb
    memoryTotalGb = $memTotalGb
    temp = 52.0
    netDownKbps = 2400
    netUpKbps = 560
  } | ConvertTo-Json

  Invoke-RestMethod -Uri "$HostUrl/api/push/telemetry" -Method Post -ContentType "application/json" -Body $payload | Out-Null
  Start-Sleep -Seconds 2
}
`;
    return new NextResponse(ps1, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename="windows-smtc.ps1"',
      },
    });
  }

  return NextResponse.json({ ok: false, error: 'Unknown bridge script' }, { status: 404 });
}
