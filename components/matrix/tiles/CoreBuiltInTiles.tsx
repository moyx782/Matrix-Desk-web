'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  computeTaskVelocity,
  formatNetworkRate,
  TILE_REGISTRY,
} from '@/lib/matrix-logic';
import type {
  BusEventItem,
  DataSourceMode,
  FocusSlotData,
  MatrixTaskItem,
  MetricSlotData,
  ScheduleItem,
  SemanticListSlotData,
  SparklineSlotData,
  StatusGridSlotData,
  TelemetryState,
  TileSlot,
} from '@/lib/matrix-types';

const WEEK_NAMES = [
  '星期日',
  '星期一',
  '星期二',
  '星期三',
  '星期四',
  '星期五',
  '星期六',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getISOWeek(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function resolveSemanticColor(color?: string): string {
  switch (color) {
    case 'emerald':
      return 'var(--m-emerald)';
    case 'amber':
      return 'var(--m-amber)';
    case 'red':
      return 'var(--m-red)';
    case 'muted':
      return 'var(--m-text-2)';
    case 'cyan':
    default:
      return 'var(--m-cyan)';
  }
}

/* ==========================================================================
   诚实零假数据待机骨架 (StandbyTileBody — 对齐 design_prototype.html)
   ========================================================================== */
export function StandbyTileBody({
  slot,
  hint,
  onOpenManager,
}: {
  slot: TileSlot;
  hint: string;
  onOpenManager: () => void;
}) {
  if (slot.type === 'event_stream' || slot.id === 'event-bus') {
    return (
      <div className="flex-1 flex flex-col justify-between p-3">
        <div className="flex items-center justify-between gap-2 text-[11px] mono-num">
          <span
            className="font-semibold tracking-wider truncate"
            style={{ color: 'var(--m-text-2)' }}
          >
            {slot.title}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenManager();
            }}
            className="px-1.5 py-0.5 border text-[10px] cursor-pointer shrink-0"
            style={{
              borderColor: 'var(--m-grid-line)',
              color: 'var(--m-cyan)',
            }}
          >
            SYS [?]
          </button>
        </div>
        <div
          className="my-auto text-xs mono-num"
          style={{ color: 'var(--m-text-3)' }}
        >
          ■ STANDBY // 等待事件流订阅或推送
        </div>
        <div
          className="flex items-center justify-between text-[10px] mono-num"
          style={{ color: 'var(--m-text-3)' }}
        >
          <span className="truncate">SLOT: {slot.id}</span>
          <span>SSE / PUSH</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col justify-between p-3">
      <div className="flex items-center justify-between gap-2 text-[11px] mono-num">
        <span
          className="font-semibold tracking-wider truncate"
          style={{ color: 'var(--m-text-2)' }}
        >
          {slot.title}
        </span>
        <span
          className="tile-action-hint px-1 border text-[10px] shrink-0"
          style={{
            borderColor: 'var(--m-grid-line)',
            color: 'var(--m-cyan)',
          }}
        >
          点击展开
        </span>
      </div>

      <div className="my-auto py-1">
        <div
          className="flex items-center gap-2 mono-num text-xs font-medium whitespace-nowrap truncate"
          style={{ color: 'var(--m-text-3)' }}
        >
          <span
            className="inline-block w-1.5 h-1.5 shrink-0"
            style={{ backgroundColor: 'var(--m-text-3)' }}
          />
          <span className="truncate">STANDBY // 等待数据源接入</span>
        </div>
        <div
          className="mt-1 text-[11px] mono-num truncate"
          style={{ color: 'var(--m-text-3)' }}
        >
          {hint}
        </div>
      </div>

      <div
        className="flex items-center justify-between gap-2 text-[10px] mono-num"
        style={{ color: 'var(--m-text-3)' }}
      >
        <span className="truncate">SLOT: {slot.id}</span>
        <span className="truncate">{slot.source}</span>
      </div>
    </div>
  );
}

/* ==========================================================================
   1. 实时时钟与锚点 (clock)
   ========================================================================== */
export function ClockAnchorTile({
  initialServerTime,
  sseStatus,
  onlineScreens,
  oledPixelShift,
  wakeLockActive,
  isFullscreen,
  syncModeLabel,
  onToggleFullscreen,
  onOpenManager,
}: {
  initialServerTime: number;
  sseStatus: 'connected' | 'reconnecting';
  onlineScreens: number;
  oledPixelShift: boolean;
  wakeLockActive: boolean;
  isFullscreen: boolean;
  syncModeLabel: string;
  onToggleFullscreen: () => void;
  onOpenManager: () => void;
}) {
  const [now, setNow] = useState<Date>(() => new Date(initialServerTime));
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const hh = pad2(now.getHours());
  const mm = pad2(now.getMinutes());
  const ss = pad2(now.getSeconds());
  const dateStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(
    now.getDate()
  )} · ${WEEK_NAMES[now.getDay()]} · W${pad2(getISOWeek(now))}`;

  const handleSecretNodeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    tapCountRef.current += 1;
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onOpenManager();
    } else {
      tapTimerRef.current = setTimeout(() => {
        tapCountRef.current = 0;
      }, 1200);
    }
  };

  return (
    <div
      onDoubleClick={(e) => {
        e.stopPropagation();
        onToggleFullscreen();
      }}
      title="双击切换全屏沉浸模式"
      className="flex-1 flex flex-col justify-between p-3.5 shift-target select-none"
    >
      {/* 顶部连接状态栏 */}
      <div className="flex items-center justify-between gap-2 text-[11px] mono-num">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-block w-2 h-2 shrink-0"
            style={{
              backgroundColor:
                sseStatus === 'connected' ? 'var(--m-emerald)' : 'var(--m-amber)',
            }}
          />
          <span className="truncate" style={{ color: 'var(--m-text-2)' }}>
            {sseStatus === 'connected'
              ? `LAN SYNC // ${onlineScreens} 屏`
              : 'RECONNECTING...'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSecretNodeClick}
          title="连续点击 5 次或按 ? 键呼出管理页"
          className="px-1 text-[10px] cursor-pointer shrink-0"
          style={{ color: 'var(--m-text-3)' }}
        >
          HOST-01
        </button>
      </div>

      {/* 中部超大等宽实时精确时钟 */}
      <div className="my-auto py-1">
        <div className="flex items-baseline mono-num leading-none">
          <span
            suppressHydrationWarning
            className="text-4xl lg:text-5xl font-bold tracking-tight"
          >
            {hh}:{mm}
          </span>
          <span
            suppressHydrationWarning
            className="text-xl lg:text-2xl font-medium ml-1.5"
            style={{ color: 'var(--m-cyan)' }}
          >
            :{ss}
          </span>
        </div>
        <div
          suppressHydrationWarning
          className="mt-2 text-xs mono-num truncate"
          style={{ color: 'var(--m-text-2)' }}
        >
          {dateStr}
        </div>
      </div>

      {/* 底部常驻状态锚点 */}
      <div
        className="flex items-center justify-between gap-2 text-[10px] mono-num"
        style={{ color: 'var(--m-text-3)' }}
      >
        <span className="truncate">
          SHIFT:{oledPixelShift ? 'ON' : 'OFF'} · WAKE:{wakeLockActive ? 'ON' : 'OFF'}
        </span>
        <span className="shrink-0">
          {isFullscreen ? '全屏中(双击退出)' : syncModeLabel}
        </span>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. 当前设备与网络诊断信息 (device_info)
   ========================================================================== */
interface BrowserSpecSnapshot {
  platform: string;
  screen: string;
  viewport: string;
  online: boolean;
  cores: string;
  tz: string;
}

export function DeviceInfoTile({
  slot,
  telemetry,
  onlineScreens,
  wakeLockActive,
  authRequired,
}: {
  slot: TileSlot;
  telemetry: TelemetryState;
  onlineScreens: number;
  wakeLockActive: boolean;
  authRequired: boolean;
}) {
  const [spec, setSpec] = useState<BrowserSpecSnapshot>({
    platform: 'WEB HOST',
    screen: 'AUTO · DPR 1',
    viewport: '100vw×100vh',
    online: true,
    cores: 'MULTI-THREAD',
    tz: 'LOCAL',
  });

  useEffect(() => {
    const updateSpec = () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'LOCAL';
      setSpec({
        platform: (navigator.platform || 'WEB').toUpperCase(),
        screen: `${window.screen.width}×${window.screen.height} · DPR ${
          window.devicePixelRatio || 1
        }`,
        viewport: `${window.innerWidth}×${window.innerHeight} px`,
        online: navigator.onLine,
        cores: navigator.hardwareConcurrency
          ? `${navigator.hardwareConcurrency} THREADS`
          : 'N/A',
        tz,
      });
    };
    const t = setTimeout(updateSpec, 0);
    window.addEventListener('resize', updateSpec);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', updateSpec);
    };
  }, []);

  const down = formatNetworkRate(telemetry.current.netDownKbps);
  const facts: Array<{ k: string; v: string; color?: string }> = [
    { k: 'PLATFORM', v: spec.platform },
    { k: 'SCREEN', v: spec.screen },
    { k: 'VIEWPORT', v: spec.viewport },
    {
      k: 'NETWORK',
      v: spec.online ? `ONLINE · ${onlineScreens} 屏同步` : 'OFFLINE',
      color: spec.online ? 'var(--m-emerald)' : 'var(--m-red)',
    },
    { k: 'CPU CORES', v: spec.cores },
    {
      k: 'HOST LOAD',
      v: `CPU ${telemetry.current.cpu.toFixed(0)}% · ${telemetry.current.temp.toFixed(
        0
      )}°C · ↓${down.value}${down.unit}`,
    },
    { k: 'TIMEZONE', v: spec.tz },
    {
      k: 'PUSH API',
      v: `:3000 ${authRequired ? '(TOKEN)' : '(OPEN)'}`,
      color: 'var(--m-cyan)',
    },
    {
      k: 'WAKELOCK',
      v: wakeLockActive ? 'ACTIVE (防休眠)' : 'OFF (点展开开启)',
      color: wakeLockActive ? 'var(--m-emerald)' : 'var(--m-text-3)',
    },
  ];

  return (
    <div className="flex-1 flex flex-col overflow-hidden select-none">
      <div
        className="flex items-center justify-between px-3 py-2 border-b text-[11px] mono-num shrink-0"
        style={{ borderColor: 'var(--m-row-line)' }}
      >
        <span
          className="font-semibold tracking-wider truncate"
          style={{ color: 'var(--m-text-2)' }}
        >
          {slot.title}
        </span>
        <span style={{ color: 'var(--m-emerald)' }}>LIVE</span>
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar px-3 py-1.5 flex flex-col justify-between">
        {facts.map((f) => (
          <div
            key={f.k}
            className="flex items-center justify-between gap-2 py-1 border-b text-[11px] mono-num"
            style={{ borderColor: 'var(--m-row-line)' }}
          >
            <span className="shrink-0" style={{ color: 'var(--m-text-3)' }}>
              {f.k}
            </span>
            <span
              className="truncate font-medium"
              style={{ color: f.color || 'var(--m-text-1)' }}
            >
              {f.v}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==========================================================================
   3. 内置操作指南块 (guide)
   ========================================================================== */
export function GuideTile({ slot }: { slot: TileSlot }) {
  const steps = [
    {
      n: '01',
      title: '呼出 Widget 与功能管理页',
      desc: '三指轻触屏幕 / 点击右下 SYS [?] / 左上 HOST-01 连击5次 / 键盘 ? 键',
    },
    {
      n: '02',
      title: '替换任意槽位瓦片与切换预设场景',
      desc: '在管理页点选 12×8 缩略网格槽位，自由替换为媒体、遥测、番茄钟等瓦片',
    },
    {
      n: '03',
      title: '自定义块展开形态',
      desc: '点击任意瓦片进入该块专属 12 栏展开视图（控制台 / 历史曲线 / 扫码）',
    },
    {
      n: '04',
      title: '局域网直推实时数据',
      desc: 'POST /api/v1/tiles/{id}/data 或 /api/push/telemetry 即刻点亮全网副屏',
    },
    {
      n: '05',
      title: '多屏同步与独立锁定',
      desc: '支持局域网全屏跟随切场景，或将单台平板设为「本机独立锁定模式」',
    },
  ];

  return (
    <div className="flex-1 flex flex-col overflow-hidden select-none">
      <div
        className="flex items-center justify-between px-3 py-2 border-b text-[11px] mono-num shrink-0"
        style={{ borderColor: 'var(--m-row-line)' }}
      >
        <span
          className="font-semibold tracking-wider truncate"
          style={{ color: 'var(--m-cyan)' }}
        >
          {slot.title}
        </span>
        <span className="text-[10px] shrink-0" style={{ color: 'var(--m-text-3)' }}>
          可随时替换
        </span>
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {steps.map((s) => (
          <div
            key={s.n}
            className="px-3 py-2 border-b flex items-start gap-2.5"
            style={{ borderColor: 'var(--m-row-line)' }}
          >
            <span
              className="mono-num text-[11px] font-semibold shrink-0"
              style={{ color: 'var(--m-cyan)' }}
            >
              {s.n}
            </span>
            <div className="min-w-0">
              <div
                className="text-xs font-medium leading-snug"
                style={{ color: 'var(--m-text-1)' }}
              >
                {s.title}
              </div>
              <div
                className="text-[11px] mt-0.5 leading-snug"
                style={{ color: 'var(--m-text-2)' }}
              >
                {s.desc}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==========================================================================
   4. 通用焦点摘要块 (focus)
   ========================================================================== */
export function FocusSummaryTile({
  slot,
  dataSourceMode,
  onOpenManager,
}: {
  slot: TileSlot;
  dataSourceMode: DataSourceMode;
  onOpenManager: () => void;
}) {
  const effectiveData = (slot.data ||
    (dataSourceMode === 'mock'
      ? TILE_REGISTRY.focus.samplePayload
      : null)) as FocusSlotData | null;

  if (!effectiveData) {
    return (
      <StandbyTileBody
        slot={slot}
        hint={`POST /api/v1/tiles/${slot.id}/data  { code, title, tag, progress }`}
        onOpenManager={onOpenManager}
      />
    );
  }

  const pct = Math.min(100, Math.max(0, Number(effectiveData.progress || 0)));

  return (
    <div className="flex-1 flex flex-col justify-between p-3.5 shift-target select-none">
      <div className="flex items-center justify-between gap-2 text-[11px] mono-num">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-block w-1.5 h-3 shrink-0"
            style={{ backgroundColor: 'var(--m-cyan)' }}
          />
          <span
            className="font-semibold tracking-wider truncate"
            style={{ color: 'var(--m-cyan)' }}
          >
            {slot.title}
          </span>
          <span
            className="px-1 border text-[10px] shrink-0"
            style={{
              borderColor: 'var(--m-grid-line)',
              color: 'var(--m-text-2)',
            }}
          >
            {String(effectiveData.tag || 'ACTIVE')}
          </span>
        </div>
        <span className="text-[10px] shrink-0" style={{ color: 'var(--m-text-3)' }}>
          LIVE PAYLOAD · 点击展开
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 my-auto">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="px-1.5 py-0.5 text-xs font-semibold mono-num border shrink-0"
              style={{
                borderColor: 'var(--m-grid-line)',
                color: 'var(--m-cyan)',
                backgroundColor: 'var(--m-tile-active)',
              }}
            >
              {String(effectiveData.code || 'RUN')}
            </span>
            <span className="text-sm lg:text-base font-semibold truncate">
              {String(effectiveData.title || '')}
            </span>
          </div>
          {effectiveData.subtitle && (
            <div
              className="mt-1 text-[11px] mono-num truncate"
              style={{ color: 'var(--m-text-2)' }}
            >
              {String(effectiveData.subtitle)}
            </div>
          )}
        </div>

        <div
          className="text-right mono-num shrink-0 px-2.5 py-1 border"
          style={{
            borderColor: 'var(--m-grid-line)',
            backgroundColor: 'var(--m-tile-hover)',
          }}
        >
          <div
            className="text-lg lg:text-xl font-bold leading-none"
            style={{ color: 'var(--m-cyan)' }}
          >
            {String(effectiveData.rightMetric || `${pct}%`)}
          </div>
          <div className="text-[10px] mt-1" style={{ color: 'var(--m-text-3)' }}>
            {String(effectiveData.rightLabel || 'PROGRESS')}
          </div>
        </div>
      </div>

      <div
        className="absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ backgroundColor: 'var(--m-row-line)' }}
      >
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: 'var(--m-cyan)' }}
        />
      </div>
    </div>
  );
}

/* ==========================================================================
   5. 关键指标与完成率 (metric)
   ========================================================================== */
export function MetricVelocityTile({
  slot,
  tasks,
  archivedCompletedCount,
  dataSourceMode,
  onOpenManager,
}: {
  slot: TileSlot;
  tasks: MatrixTaskItem[];
  archivedCompletedCount: number;
  dataSourceMode: DataSourceMode;
  onOpenManager: () => void;
}) {
  const isBoundToTaskVelocity = slot.source === 'lan://task-velocity';
  let effective: MetricSlotData | null = null;

  if (slot.data) {
    effective = slot.data as unknown as MetricSlotData;
  } else if (isBoundToTaskVelocity) {
    const vel = computeTaskVelocity(tasks, archivedCompletedCount);
    effective = {
      value: pad2(vel.doneCount),
      total: pad2(vel.totalCount),
      percent: vel.percent,
      meta1: `REMAINING: ${vel.activeCount}`,
      meta2: `BLOCKED: ${vel.blockedCount}`,
    };
  } else if (dataSourceMode === 'mock') {
    effective = TILE_REGISTRY.metric.samplePayload as unknown as MetricSlotData;
  }

  if (!effective) {
    return (
      <StandbyTileBody
        slot={slot}
        hint="接收 { value, total, percent, meta1, meta2 } 实时渲染核心指标"
        onOpenManager={onOpenManager}
      />
    );
  }

  const pct = Math.min(100, Math.max(0, Number(effective.percent || 0)));

  return (
    <div className="flex-1 flex flex-col justify-between p-3.5 shift-target select-none">
      <div className="flex items-center justify-between gap-2 text-[11px] mono-num">
        <span
          className="font-semibold tracking-wider truncate"
          style={{ color: 'var(--m-text-2)' }}
        >
          {slot.title}
        </span>
        <span className="font-semibold shrink-0" style={{ color: 'var(--m-emerald)' }}>
          {pct}%
        </span>
      </div>

      <div className="my-auto flex items-baseline justify-between mono-num">
        <div className="leading-none">
          <span className="text-3xl lg:text-4xl font-bold">
            {String(effective.value)}
          </span>
          <span
            className="text-base lg:text-lg mx-0.5"
            style={{ color: 'var(--m-text-3)' }}
          >
            /
          </span>
          <span
            className="text-base lg:text-lg font-medium"
            style={{ color: 'var(--m-text-2)' }}
          >
            {String(effective.total)}
          </span>
        </div>
        <div
          className="text-right text-[10px] space-y-0.5"
          style={{ color: 'var(--m-text-3)' }}
        >
          <div>{String(effective.meta1 || '')}</div>
          <div
            style={{
              color: String(effective.meta2 || '').includes('BLOCKED: 0')
                ? 'var(--m-text-3)'
                : 'var(--m-rose)',
            }}
          >
            {String(effective.meta2 || '')}
          </div>
        </div>
      </div>

      <div
        className="w-full h-[3px]"
        style={{ backgroundColor: 'var(--m-row-line)' }}
      >
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: 'var(--m-emerald)' }}
        />
      </div>
    </div>
  );
}

/* ==========================================================================
   6. 2×2 极细线子网格节点状态灯阵 (status_grid)
   ========================================================================== */
export function StatusGridTile({
  slot,
  telemetry,
  onlineScreens,
  sseStatus,
  dataSourceMode,
  onOpenManager,
}: {
  slot: TileSlot;
  telemetry: TelemetryState;
  onlineScreens: number;
  sseStatus: 'connected' | 'reconnecting';
  dataSourceMode: DataSourceMode;
  onOpenManager: () => void;
}) {
  const isBoundLive = slot.source === 'lan://services';
  let data: StatusGridSlotData | null = null;

  if (slot.data && Array.isArray((slot.data as unknown as StatusGridSlotData).nodes)) {
    data = slot.data as unknown as StatusGridSlotData;
  } else if (isBoundLive || dataSourceMode === 'mock') {
    const cpuWarn = telemetry.current.cpu >= 78;
    data = {
      nodes: [
        {
          name: 'API-GW',
          metric: '99.99% · 11ms',
          label: 'HEALTHY',
          state: 'ok',
        },
        {
          name: 'HOST-NODE',
          metric: `CPU ${telemetry.current.cpu.toFixed(0)}% · ${telemetry.current.temp.toFixed(
            0
          )}°C`,
          label: telemetry.current.hostname,
          state: cpuWarn ? 'warn' : 'ok',
        },
        {
          name: 'CI-MAIN',
          metric: '#843 PASSED',
          label: 'STEP 4/4 SYNC',
          state: 'ok',
        },
        {
          name: 'LAN-SSE',
          metric: `${onlineScreens} ONLINE`,
          label: sseStatus === 'connected' ? 'REALTIME BUS' : 'RECONNECT',
          state: sseStatus === 'connected' ? 'ok' : 'warn',
        },
      ],
    };
  }

  if (!data) {
    return (
      <StandbyTileBody
        slot={slot}
        hint="接收 nodes[] 数组以内部 2×2 细线子网格展示节点状态"
        onOpenManager={onOpenManager}
      />
    );
  }

  return (
    <div
      className="w-full h-full grid grid-cols-2 grid-rows-2 select-none"
      style={{ backgroundColor: 'var(--m-row-line)', gap: '1px' }}
    >
      {data.nodes.slice(0, 4).map((n, idx) => {
        const dotColor =
          n.state === 'warn'
            ? 'var(--m-amber)'
            : n.state === 'crit'
              ? 'var(--m-red)'
              : 'var(--m-emerald)';
        const bg =
          n.state === 'warn'
            ? 'var(--m-warn-bg)'
            : n.state === 'crit'
              ? 'var(--m-crit-bg)'
              : 'var(--m-tile-bg)';
        return (
          <div
            key={`${n.name}-${idx}`}
            className="p-2.5 flex flex-col justify-between mono-num"
            style={{ backgroundColor: bg }}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold truncate">{n.name}</span>
              <span
                className={`w-2 h-2 shrink-0 ${
                  n.state === 'warn' ? 'dot-breathe' : ''
                }`}
                style={{ backgroundColor: dotColor }}
              />
            </div>
            <div>
              <div
                className="text-[10px] truncate"
                style={{
                  color: n.state === 'ok' ? 'var(--m-text-2)' : dotColor,
                }}
              >
                {n.metric}
              </div>
              <div
                className="text-[9px] truncate mt-0.5"
                style={{ color: 'var(--m-text-3)' }}
              >
                {n.label}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ==========================================================================
   7. 底部无缝贴边趋势微图 (sparkline)
   ========================================================================== */
export function SparklineTrendTile({
  slot,
  telemetry,
  dataSourceMode,
  onOpenManager,
}: {
  slot: TileSlot;
  telemetry: TelemetryState;
  dataSourceMode: DataSourceMode;
  onOpenManager: () => void;
}) {
  const isBoundLive = slot.source === 'lan://telemetry-spark';
  let data: SparklineSlotData | null = null;

  if (slot.data && Array.isArray((slot.data as unknown as SparklineSlotData).series)) {
    data = slot.data as unknown as SparklineSlotData;
  } else if (isBoundLive || dataSourceMode === 'mock') {
    const series = telemetry.history.slice(-28).map((p) => p.cpu);
    const prev = series.length >= 2 ? series[series.length - 2] : telemetry.current.cpu;
    const diff = telemetry.current.cpu - prev;
    const down = formatNetworkRate(telemetry.current.netDownKbps);
    data = {
      current: `${telemetry.current.cpu.toFixed(1)}%`,
      delta: `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`,
      sub: `↓ ${down.value} ${down.unit}`,
      series: series.length > 1 ? series : [32, 36, telemetry.current.cpu],
    };
  }

  if (!data) {
    return (
      <StandbyTileBody
        slot={slot}
        hint="接收 series[] 与当前值渲染实时折线面积微图"
        onOpenManager={onOpenManager}
      />
    );
  }

  const pts = data.series.length > 0 ? data.series : [20, 30, 25];
  const max = Math.max(...pts, 85);
  const min = Math.min(...pts, 10);
  const span = Math.max(max - min, 1);
  const coords = pts
    .map((v, idx) => {
      const x = (idx / Math.max(pts.length - 1, 1)) * 300;
      const y = 94 - ((v - min) / span) * 78;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex-1 flex flex-col justify-between relative select-none">
      <div className="p-3.5 z-10 pointer-events-none">
        <div className="flex items-center justify-between gap-2 text-[11px] mono-num">
          <span
            className="font-semibold tracking-wider truncate"
            style={{ color: 'var(--m-text-2)' }}
          >
            {slot.title}
          </span>
          <span className="text-[10px] shrink-0" style={{ color: 'var(--m-cyan)' }}>
            {data.sub || ''}
          </span>
        </div>
        <div className="mt-1.5 flex items-baseline gap-2.5 mono-num">
          <span className="text-2xl lg:text-3xl font-bold leading-none">
            {data.current}
          </span>
          {data.delta && (
            <span
              className="text-[11px]"
              style={{
                color: data.delta.startsWith('+')
                  ? 'var(--m-amber)'
                  : 'var(--m-emerald)',
              }}
            >
              {data.delta}
            </span>
          )}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 h-[56%] pointer-events-none">
        <svg
          className="w-full h-full block"
          preserveAspectRatio="none"
          viewBox="0 0 300 100"
        >
          <polygon
            fill="rgba(6, 182, 212, 0.18)"
            points={`0,100 ${coords} 300,100`}
          />
          <polyline
            fill="none"
            stroke="var(--m-cyan)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            points={coords}
          />
        </svg>
      </div>
    </div>
  );
}

/* ==========================================================================
   8. 实时事件流与隐式 SYS [?] 触发器 (event_stream)
   ========================================================================== */
export function EventStreamTile({
  slot,
  eventLog,
  dataSourceMode,
  onOpenManager,
}: {
  slot: TileSlot;
  eventLog: BusEventItem[];
  dataSourceMode: DataSourceMode;
  onOpenManager: () => void;
}) {
  const isBoundLive = slot.source === 'lan://event-bus';
  const pushedEvents = Array.isArray(slot.data?.events)
    ? (slot.data.events as BusEventItem[])
    : null;

  const activeEvents =
    pushedEvents || (isBoundLive || dataSourceMode === 'mock' ? eventLog : null);

  if (!activeEvents || activeEvents.length === 0) {
    return (
      <StandbyTileBody
        slot={slot}
        hint={`POST /api/v1/tiles/${slot.id}/events 底部推入实时日志`}
        onOpenManager={onOpenManager}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative select-none">
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b text-[11px] mono-num z-20 shrink-0"
        style={{
          borderColor: 'var(--m-row-line)',
          backgroundColor: 'var(--m-tile-bg)',
        }}
      >
        <span
          className="font-semibold tracking-wider truncate"
          style={{ color: 'var(--m-text-2)' }}
        >
          {slot.title}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenManager();
          }}
          className="px-1.5 py-0.5 border text-[10px] cursor-pointer shrink-0"
          style={{
            borderColor: 'var(--m-grid-line)',
            color: 'var(--m-cyan)',
          }}
        >
          SYS [?]
        </button>
      </div>

      <div className="fade-top-mask" />

      <div className="flex-1 overflow-hidden px-3 py-1.5 flex flex-col justify-end gap-1 mono-num text-[11px]">
        {activeEvents.slice(-6).map((e, idx) => (
          <div
            key={e.id || `${e.ts}-${idx}`}
            className="flex items-center gap-1.5 truncate leading-tight"
          >
            <span className="shrink-0" style={{ color: 'var(--m-text-3)' }}>
              {e.ts}
            </span>
            <span
              className="shrink-0 font-semibold"
              style={{ color: resolveSemanticColor(e.color) }}
            >
              [{e.tag}]
            </span>
            <span className="truncate" style={{ color: 'var(--m-text-2)' }}>
              {e.msg}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==========================================================================
   9. 通用语义列表/队列 (semantic_list)
   ========================================================================== */
export function SemanticListTile({
  slot,
  dataSourceMode,
  onOpenManager,
}: {
  slot: TileSlot;
  dataSourceMode: DataSourceMode;
  onOpenManager: () => void;
}) {
  const effective = (slot.data ||
    (dataSourceMode === 'mock'
      ? TILE_REGISTRY.semantic_list.samplePayload
      : null)) as SemanticListSlotData | null;

  if (!effective || !Array.isArray(effective.items)) {
    return (
      <StandbyTileBody
        slot={slot}
        hint="接收 items[] 渲染高密度语义列表（任务 / Agent 队列）"
        onOpenManager={onOpenManager}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden select-none">
      <div
        className="flex items-center justify-between px-3 py-2 border-b text-[11px] mono-num shrink-0"
        style={{ borderColor: 'var(--m-row-line)' }}
      >
        <span className="font-semibold truncate">{slot.title}</span>
        <span
          className="px-1.5"
          style={{
            backgroundColor: 'var(--m-tile-hover)',
            color: 'var(--m-text-2)',
          }}
        >
          {effective.items.length}
        </span>
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {effective.items.map((it, idx) => {
          const bar =
            it.level === 'crit'
              ? 'var(--m-red)'
              : it.level === 'warn'
                ? 'var(--m-amber)'
                : it.level === 'active'
                  ? 'var(--m-cyan)'
                  : 'transparent';
          return (
            <div
              key={`${it.code}-${idx}`}
              className="relative flex items-center gap-2 pl-3 pr-2.5 py-2 border-b"
              style={{ borderColor: 'var(--m-row-line)' }}
            >
              <span
                className="absolute left-0 top-0 bottom-0 w-[2px]"
                style={{ backgroundColor: bar }}
              />
              <span
                className="mono-num text-[11px] font-semibold w-[56px] shrink-0"
                style={{ color: 'var(--m-text-2)' }}
              >
                {it.code}
              </span>
              <span className="text-xs truncate flex-1">{it.title}</span>
              <span
                className="mono-num text-[10px] px-1 border shrink-0"
                style={{
                  borderColor: 'var(--m-grid-line)',
                  color: bar === 'transparent' ? 'var(--m-text-3)' : bar,
                }}
              >
                {it.badge}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ==========================================================================
   10. 万用键值 / 跨屏便签块 (kv_card)
   ========================================================================== */
export function KvCardTile({
  slot,
  quickMemo,
  dataSourceMode,
  onOpenManager,
}: {
  slot: TileSlot;
  quickMemo: string;
  dataSourceMode: DataSourceMode;
  onOpenManager: () => void;
}) {
  const effective =
    slot.data ||
    (dataSourceMode === 'mock'
      ? ({
          ...TILE_REGISTRY.kv_card.samplePayload,
          memo: quickMemo.slice(0, 32),
        } as Record<string, unknown>)
      : null);

  if (!effective) {
    return (
      <StandbyTileBody
        slot={slot}
        hint="接收任意 JSON 键值对象自动渲染等宽信息表（展开可编辑跨屏便签）"
        onOpenManager={onOpenManager}
      />
    );
  }

  const entries = Object.entries(effective);
  return (
    <div className="flex-1 flex flex-col overflow-hidden select-none">
      <div
        className="flex items-center justify-between px-3 py-2 border-b text-[11px] mono-num shrink-0"
        style={{ borderColor: 'var(--m-row-line)' }}
      >
        <span
          className="font-semibold truncate"
          style={{ color: 'var(--m-text-2)' }}
        >
          {slot.title}
        </span>
        <span style={{ color: 'var(--m-cyan)' }}>KV</span>
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar px-3 py-1">
        {entries.map(([k, v]) => (
          <div
            key={k}
            className="flex items-center justify-between gap-2 py-1 border-b text-[11px] mono-num"
            style={{ borderColor: 'var(--m-row-line)' }}
          >
            <span className="shrink-0" style={{ color: 'var(--m-text-3)' }}>
              {k}
            </span>
            <span className="truncate">
              {typeof v === 'object' ? JSON.stringify(v) : String(v)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==========================================================================
   11. 今日日程时间轴 (schedule — 对齐 code_artifact.html 1px 青蓝游标)
   ========================================================================== */
export function ScheduleTimelineTile({
  slot,
  schedule,
  initialServerTime,
}: {
  slot: TileSlot;
  schedule: ScheduleItem[];
  initialServerTime: number;
}) {
  const [now, setNow] = useState<Date>(() => new Date(initialServerTime));

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const startSpan = 510; // 08:30
  const endSpan = 1290; // 21:30
  const rawRatio = ((currentMinutes - startSpan) / (endSpan - startSpan)) * 100;
  const cursorRatio = Math.max(6, Math.min(94, rawRatio));

  let nextDiff: number | null = null;
  for (const item of schedule) {
    if (item.minutes > currentMinutes) {
      nextDiff = item.minutes - currentMinutes;
      break;
    }
  }

  const etaLabel =
    nextDiff !== null
      ? nextDiff >= 60
        ? `NEXT IN ${Math.floor(nextDiff / 60)}H ${nextDiff % 60}M`
        : `NEXT IN ${nextDiff}M`
      : 'ALL CLEAR TODAY';

  return (
    <div className="flex-1 flex flex-col overflow-hidden select-none">
      <div
        className="flex items-center justify-between px-3.5 py-2.5 border-b text-[11px] mono-num shrink-0"
        style={{ borderColor: 'var(--m-row-line)' }}
      >
        <span
          className="font-semibold tracking-wider truncate"
          style={{ color: 'var(--m-text-2)' }}
        >
          {slot.title}
        </span>
        <span
          suppressHydrationWarning
          className="text-[10px] shrink-0"
          style={{ color: 'var(--m-cyan)' }}
        >
          {etaLabel}
        </span>
      </div>

      <div className="relative flex-1 overflow-y-auto no-scrollbar px-3.5 py-2 flex flex-col justify-between">
        {/* 动态 1px 青蓝色当前时间游标 */}
        <div
          className="time-cursor-line absolute left-0 right-0 h-[1px] z-20 pointer-events-none flex items-center"
          style={{
            top: `${cursorRatio.toFixed(1)}%`,
            backgroundColor: 'var(--m-cyan)',
          }}
        >
          <span
            className="inline-block w-1.5 h-1.5"
            style={{ backgroundColor: 'var(--m-cyan)' }}
          />
          <span
            suppressHydrationWarning
            className="ml-auto mr-2 px-1 text-[9px] mono-num font-semibold"
            style={{ backgroundColor: 'var(--m-cyan)', color: '#09090B' }}
          >
            {pad2(now.getHours())}:{pad2(now.getMinutes())}
          </span>
        </div>

        <div className="flex flex-col justify-between h-full py-1">
          {schedule.map((item) => {
            const isPast = currentMinutes >= item.minutes + 30;
            const isCurrent =
              currentMinutes >= item.minutes - 15 &&
              currentMinutes < item.minutes + 30;
            const dotColor = isCurrent
              ? 'var(--m-cyan)'
              : isPast
                ? 'var(--m-text-3)'
                : 'var(--m-text-2)';
            return (
              <div
                key={item.id}
                className={`flex items-center gap-2.5 py-1 transition-opacity ${
                  isPast ? 'opacity-40' : 'opacity-100'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                <span
                  className="mono-num text-xs font-semibold shrink-0"
                  style={{
                    color: isCurrent ? 'var(--m-cyan)' : 'var(--m-text-1)',
                  }}
                >
                  {item.time}
                </span>
                <span
                  className="mono-num text-[10px] px-1 border shrink-0"
                  style={{
                    borderColor: 'var(--m-grid-line)',
                    color: 'var(--m-text-3)',
                  }}
                >
                  {item.code}
                </span>
                <span
                  className="text-xs truncate"
                  style={{
                    color: isPast ? 'var(--m-text-2)' : 'var(--m-text-1)',
                  }}
                >
                  {item.title}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
