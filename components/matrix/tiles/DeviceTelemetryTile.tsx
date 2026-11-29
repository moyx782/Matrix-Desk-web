'use client';

import React from 'react';
import { formatNetworkRate } from '@/lib/matrix-logic';
import type { TelemetryState, TileSlot } from '@/lib/matrix-types';

interface DeviceTelemetryTileProps {
  slot: TileSlot;
  telemetry: TelemetryState;
}

function buildPolyline(
  values: number[],
  minVal: number,
  maxVal: number,
  width = 320,
  height = 72
): { line: string; area: string } {
  if (values.length === 0) {
    return {
      line: `0,${height} ${width},${height}`,
      area: `0,${height} ${width},${height}`,
    };
  }
  const span = Math.max(1, maxVal - minVal);
  const pts = values.map((v, idx) => {
    const x = values.length === 1 ? width : (idx / (values.length - 1)) * width;
    const clamped = Math.min(maxVal, Math.max(minVal, v));
    const y = height - 4 - ((clamped - minVal) / span) * (height - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const joined = pts.join(' ');
  return {
    line: joined,
    area: `0,${height} ${joined} ${width},${height}`,
  };
}

export function DeviceTelemetryTile({
  slot,
  telemetry,
}: DeviceTelemetryTileProps) {
  const cur = telemetry.current;
  const history = telemetry.history.slice(-36);
  const down = formatNetworkRate(cur.netDownKbps);
  const up = formatNetworkRate(cur.netUpKbps);

  const cpuSvg = buildPolyline(
    history.map((h) => h.cpu),
    0,
    100
  );
  const memSvg = buildPolyline(
    history.map((h) => h.memory),
    0,
    100
  );

  const isWide = slot.w >= 5;
  const tempColor =
    cur.temp >= 80
      ? 'var(--m-red)'
      : cur.temp >= 68
        ? 'var(--m-amber)'
        : 'var(--m-emerald)';

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden select-none">
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2 border-b text-[11px] mono-num shrink-0"
        style={{ borderColor: 'var(--m-row-line)' }}
      >
        <span
          className="font-semibold tracking-wider truncate"
          style={{ color: 'var(--m-text-2)' }}
        >
          {slot.title}
        </span>
        <span className="shrink-0" style={{ color: tempColor }}>
          {cur.hostname} · {cur.temp.toFixed(1)}°C
        </span>
      </div>

      {/* 2x2 or 4-col Hairline Metric Subgrid */}
      <div
        className={`grid ${
          isWide ? 'grid-cols-4' : 'grid-cols-2'
        } border-b shrink-0`}
        style={{
          backgroundColor: 'var(--m-row-line)',
          borderColor: 'var(--m-row-line)',
          gap: '1px',
        }}
      >
        <div
          className="p-2.5 mono-num flex flex-col justify-between"
          style={{ backgroundColor: 'var(--m-tile-bg)' }}
        >
          <span className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
            CPU LOAD
          </span>
          <span className="text-lg lg:text-xl font-bold mt-0.5">
            {cur.cpu.toFixed(1)}%
          </span>
          <div
            className="w-full h-[2px] mt-1.5"
            style={{ backgroundColor: 'var(--m-row-line)' }}
          >
            <div
              className="h-full"
              style={{
                width: `${Math.min(100, cur.cpu)}%`,
                backgroundColor: 'var(--m-cyan)',
              }}
            />
          </div>
        </div>

        <div
          className="p-2.5 mono-num flex flex-col justify-between"
          style={{ backgroundColor: 'var(--m-tile-bg)' }}
        >
          <span className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
            MEMORY
          </span>
          <span className="text-lg lg:text-xl font-bold mt-0.5">
            {cur.memory.toFixed(0)}%
          </span>
          <span className="text-[10px] mt-1" style={{ color: 'var(--m-text-2)' }}>
            {cur.memoryUsedGb.toFixed(1)}/{cur.memoryTotalGb}G
          </span>
        </div>

        <div
          className="p-2.5 mono-num flex flex-col justify-between"
          style={{ backgroundColor: 'var(--m-tile-bg)' }}
        >
          <span className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
            GPU / TEMP
          </span>
          <span className="text-base lg:text-lg font-bold mt-0.5">
            {cur.gpu.toFixed(0)}%
          </span>
          <span className="text-[10px] mt-1" style={{ color: tempColor }}>
            CORE {cur.temp.toFixed(0)}°C
          </span>
        </div>

        <div
          className="p-2.5 mono-num flex flex-col justify-between"
          style={{ backgroundColor: 'var(--m-tile-bg)' }}
        >
          <span className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
            NET RX / TX
          </span>
          <span
            className="text-xs lg:text-sm font-bold mt-0.5 truncate"
            style={{ color: 'var(--m-cyan)' }}
          >
            ↓{down.value}
            {down.unit}
          </span>
          <span
            className="text-[10px] mt-1 truncate"
            style={{ color: 'var(--m-emerald)' }}
          >
            ↑{up.value}
            {up.unit}
          </span>
        </div>
      </div>

      {/* Bottom Edge-to-Edge Dual SVG Sparkline */}
      <div className="flex-1 min-h-[56px] relative flex flex-col justify-end">
        <svg
          className="w-full h-full block"
          viewBox="0 0 320 72"
          preserveAspectRatio="none"
        >
          <polygon fill="rgba(6, 182, 212, 0.16)" points={cpuSvg.area} />
          <polyline
            fill="none"
            stroke="var(--m-cyan)"
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
            points={cpuSvg.line}
          />
          <polyline
            fill="none"
            stroke="var(--m-emerald)"
            strokeWidth="1.2"
            strokeOpacity="0.72"
            vectorEffect="non-scaling-stroke"
            points={memSvg.line}
          />
        </svg>
      </div>
    </div>
  );
}
