'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Disc3,
  Download,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import {
  computePomodoroRemaining,
  formatDuration,
  formatNetworkRate,
  MOCK_PLAYLIST,
  POMODORO_PRESETS,
  TILE_REGISTRY,
} from '@/lib/matrix-logic';
import type {
  AlertLevel,
  FeatureSettings,
  MatrixTaskItem,
  MediaControlAction,
  MediaControlCommand,
  MediaTrackState,
  PomodoroMode,
  PomodoroState,
  ScheduleItem,
  TaskPriority,
  TelemetryState,
  TileSlot,
} from '@/lib/matrix-types';

interface ExpandedTileOverlayProps {
  slot: TileSlot | null;
  lanBaseUrl: string;
  features: FeatureSettings;
  telemetry: TelemetryState;
  media: MediaTrackState;
  pendingCommands: MediaControlCommand[];
  tasks: MatrixTaskItem[];
  schedule: ScheduleItem[];
  pomodoro: PomodoroState;
  quickMemo: string;
  wakeLockActive: boolean;
  isFullscreen: boolean;
  onClose: () => void;
  onReplaceSlotInManager: (slotId: string) => void;
  onUpdateSlotAlert: (slotId: string, alert: AlertLevel) => void;
  onPushSampleToSlot: (slot: TileSlot) => Promise<void>;
  onMediaCommand: (action: MediaControlAction, value?: number) => void;
  onPushMediaPreset: (presetIndex: number) => Promise<void>;
  onPomodoroAction: (action: {
    type: 'start' | 'pause' | 'toggle' | 'reset' | 'set_mode' | 'focus_task';
    mode?: PomodoroMode;
    minutes?: number;
    taskId?: string;
  }) => void;
  onAddTask: (title: string, priority: TaskPriority) => void;
  onCycleTaskStatus: (taskId: string) => void;
  onArchiveTask: (taskId: string) => void;
  onSaveQuickMemo: (memo: string) => void;
  onAddScheduleItem: (time: string, code: string, title: string) => void;
  onRemoveScheduleItem: (id: string) => void;
  onToggleWakeLock: () => void;
  onToggleFullscreen: () => void;
}

function buildChartSvg(values: number[], minVal = 0, maxVal = 100) {
  const w = 520;
  const h = 140;
  if (values.length === 0) {
    return { line: `0,${h} ${w},${h}`, area: `0,${h} ${w},${h}` };
  }
  const span = Math.max(1, maxVal - minVal);
  const pts = values.map((v, idx) => {
    const x = values.length === 1 ? w : (idx / (values.length - 1)) * w;
    const clamped = Math.min(maxVal, Math.max(minVal, v));
    const y = h - 6 - ((clamped - minVal) / span) * (h - 16);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = pts.join(' ');
  return {
    line,
    area: `0,${h} ${line} ${w},${h}`,
  };
}

export function ExpandedTileOverlay({
  slot,
  lanBaseUrl,
  features,
  telemetry,
  media,
  pendingCommands,
  tasks,
  schedule,
  pomodoro,
  quickMemo,
  wakeLockActive,
  isFullscreen,
  onClose,
  onReplaceSlotInManager,
  onUpdateSlotAlert,
  onPushSampleToSlot,
  onMediaCommand,
  onPushMediaPreset,
  onPomodoroAction,
  onAddTask,
  onCycleTaskStatus,
  onArchiveTask,
  onSaveQuickMemo,
  onAddScheduleItem,
  onRemoveScheduleItem,
  onToggleWakeLock,
  onToggleFullscreen,
}: ExpandedTileOverlayProps) {
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [memoDraft, setMemoDraft] = useState<string>(quickMemo);
  const [memoSavedHint, setMemoSavedHint] = useState(false);
  const [taskInput, setTaskInput] = useState('');
  const [schTime, setSchTime] = useState('15:00');
  const [schCode, setSchCode] = useState('SYNC');
  const [schTitle, setSchTitle] = useState('');
  const [pushingSlot, setPushingSlot] = useState(false);

  useEffect(() => {
    if (!slot) return;
    const id = setInterval(() => setClockNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [slot]);

  useEffect(() => {
    const t = setTimeout(() => {
      setMemoDraft(quickMemo);
    }, 0);
    return () => clearTimeout(t);
  }, [quickMemo, slot?.id]);

  if (!slot) return null;

  const meta = TILE_REGISTRY[slot.type] || TILE_REGISTRY.kv_card;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const timeText = `${pad2(clockNow.getHours())}:${pad2(
    clockNow.getMinutes()
  )}:${pad2(clockNow.getSeconds())}`;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const buildCurlExample = (): string => {
    if (slot.type === 'now_playing') {
      return `curl -X POST ${lanBaseUrl}/api/push/media \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Midnight Signal","artist":"Desk Synth","durationSec":240,"positionSec":42,"isPlaying":true}'`;
    }
    if (slot.type === 'telemetry') {
      return `curl -X POST ${lanBaseUrl}/api/push/telemetry \\\n  -H "Content-Type: application/json" \\\n  -d '{"hostname":"WORKSTATION-01","cpu":48.5,"memory":62.0,"temp":58.2,"netDownKbps":4200,"netUpKbps":860}'`;
    }
    if (slot.type === 'event_stream') {
      return `curl -X POST ${lanBaseUrl}/api/v1/tiles/${slot.id}/events \\\n  -H "Content-Type: application/json" \\\n  -d '{"tag":"AGT","color":"cyan","msg":"build pipeline step 4 passed"}'`;
    }
    const sample = meta.samplePayload || { status: 'OK', value: 42 };
    return `curl -X POST ${lanBaseUrl}/api/v1/tiles/${slot.id}/data \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(sample)}'`;
  };

  const curlCmd = buildCurlExample();

  const renderLeftWorkspace = () => {
    // 1. Clock or Guide: Studio Clock + Scannable LAN QR Code + Quick Controls
    if (slot.type === 'clock' || slot.type === 'guide') {
      const qrSrc = `/api/qrcode?text=${encodeURIComponent(lanBaseUrl)}`;
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--m-row-line)' }}>
            <div>
              <div
                suppressHydrationWarning
                className="mono-num text-4xl sm:text-5xl font-bold tracking-tight"
              >
                {timeText}
              </div>
              <div className="text-xs mono-num mt-1.5" style={{ color: 'var(--m-text-2)' }}>
                双击主看板时钟块切换全屏 · 三指轻触或按 ? 键打开管理抽屉
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="px-2.5 py-1.5 border text-xs mono-num cursor-pointer"
                style={{
                  borderColor: isFullscreen ? 'var(--m-cyan)' : 'var(--m-grid-line)',
                  color: isFullscreen ? 'var(--m-cyan)' : 'var(--m-text-1)',
                }}
              >
                {isFullscreen ? '退出全屏' : '进入全屏'}
              </button>
              <button
                type="button"
                onClick={onToggleWakeLock}
                className="px-2.5 py-1.5 border text-xs mono-num cursor-pointer"
                style={{
                  borderColor: wakeLockActive ? 'var(--m-emerald)' : 'var(--m-grid-line)',
                  color: wakeLockActive ? 'var(--m-emerald)' : 'var(--m-text-1)',
                }}
              >
                常亮防休眠: {wakeLockActive ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <div
            className="p-3 border flex flex-col sm:flex-row items-start sm:items-center gap-4"
            style={{
              borderColor: 'var(--m-grid-line)',
              backgroundColor: 'var(--m-tile-hover)',
            }}
          >
            <div
              className="w-28 h-28 border p-1.5 shrink-0 flex items-center justify-center"
              style={{
                borderColor: 'var(--m-grid-line)',
                backgroundColor: '#FFFFFF',
              }}
            >
              <img
                src={qrSrc}
                alt="局域网副屏扫码直连二维码"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-xs font-semibold" style={{ color: 'var(--m-cyan)' }}>
                LAN ACCESS // 平板或手机副屏扫码直连
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--m-text-2)' }}>
                同一局域网下的 iPad、Android 平板或旧手机扫码即可零配置同步当前看板布局、媒体进度与遥测曲线。
              </p>
              <div className="flex items-center gap-2">
                <code
                  className="mono-num text-[11px] px-2 py-1 border truncate flex-1"
                  style={{
                    borderColor: 'var(--m-grid-line)',
                    backgroundColor: 'var(--m-tile-bg)',
                  }}
                >
                  {lanBaseUrl}
                </code>
                <button
                  type="button"
                  onClick={() => copyText('lan-url', lanBaseUrl)}
                  className="px-2.5 py-1 border text-[11px] mono-num cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--m-grid-line)',
                    color: 'var(--m-cyan)',
                  }}
                >
                  {copiedKey === 'lan-url' ? '已复制' : '复制地址'}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 2. Device Info: Hardware & WakeLock Console
    if (slot.type === 'device_info') {
      const down = formatNetworkRate(telemetry.current.netDownKbps);
      const up = formatNetworkRate(telemetry.current.netUpKbps);
      return (
        <div className="space-y-3">
          <div className="text-xs mono-num" style={{ color: 'var(--m-cyan)' }}>
            DEVICE & HOST DIAGNOSTICS // 副屏与宿主机实时诊断
          </div>
          <div
            className="grid grid-cols-2 sm:grid-cols-3"
            style={{ backgroundColor: 'var(--m-grid-line)', gap: '1px' }}
          >
            {[
              { k: 'HOST NODE', v: telemetry.current.hostname },
              { k: 'CPU / TEMP', v: `${telemetry.current.cpu.toFixed(1)}% · ${telemetry.current.temp.toFixed(1)}°C` },
              { k: 'MEMORY', v: `${telemetry.current.memoryUsedGb.toFixed(1)} / ${telemetry.current.memoryTotalGb} GB` },
              { k: 'NET DOWN', v: `${down.value} ${down.unit}` },
              { k: 'NET UP', v: `${up.value} ${up.unit}` },
              { k: 'THEME', v: features.theme === 'oled' ? 'OLED DARK' : 'E-INK LIGHT' },
            ].map((item) => (
              <div
                key={item.k}
                className="p-2.5 mono-num"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
                  {item.k}
                </div>
                <div className="text-xs font-semibold mt-1 truncate">{item.v}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onToggleWakeLock}
              className="px-3 py-1.5 border text-xs mono-num cursor-pointer"
              style={{
                borderColor: wakeLockActive ? 'var(--m-emerald)' : 'var(--m-grid-line)',
                color: wakeLockActive ? 'var(--m-emerald)' : 'var(--m-text-1)',
              }}
            >
              屏幕常亮防休眠 (Wake Lock): {wakeLockActive ? '已激活' : '点击开启'}
            </button>
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="px-3 py-1.5 border text-xs mono-num cursor-pointer"
              style={{
                borderColor: isFullscreen ? 'var(--m-cyan)' : 'var(--m-grid-line)',
                color: isFullscreen ? 'var(--m-cyan)' : 'var(--m-text-1)',
              }}
            >
              全屏沉浸显示: {isFullscreen ? '已开启' : '点击进入'}
            </button>
          </div>
        </div>
      );
    }

    // 3. Now Playing: Full Cross-Device Media Console + Bridge Scripts
    if (slot.type === 'now_playing') {
      return (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div
              className="w-20 h-20 border shrink-0 overflow-hidden flex items-center justify-center"
              style={{
                borderColor: 'var(--m-grid-line)',
                backgroundColor: 'var(--m-tile-hover)',
              }}
            >
              {media.coverUrl ? (
                <img
                  src={media.coverUrl}
                  alt={`${media.title} 封面`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc3 className="w-8 h-8" style={{ color: 'var(--m-cyan)' }} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] mono-num" style={{ color: 'var(--m-cyan)' }}>
                SOURCE: {media.sourcePlatform} · VOL {media.volume}%
              </div>
              <div className="text-lg font-semibold truncate mt-0.5">{media.title}</div>
              <div className="text-xs truncate" style={{ color: 'var(--m-text-2)' }}>
                {media.artist} · {media.album}
              </div>
            </div>
          </div>

          {/* Seek & Transport */}
          <div className="space-y-2">
            <input
              type="range"
              aria-label="播放进度定位"
              min={0}
              max={Math.max(1, media.durationSec)}
              value={Math.round(media.positionSec)}
              onChange={(e) => onMediaCommand('seek', Number(e.target.value))}
              className="w-full h-1 accent-cyan-400 cursor-pointer"
            />
            <div className="flex items-center justify-between text-[11px] mono-num" style={{ color: 'var(--m-text-2)' }}>
              <span>{formatDuration(media.positionSec)}</span>
              <span>{formatDuration(media.durationSec)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="上一首曲目"
                  onClick={() => onMediaCommand('prev')}
                  className="px-2.5 py-1.5 border cursor-pointer flex items-center gap-1 text-xs mono-num"
                  style={{ borderColor: 'var(--m-grid-line)' }}
                >
                  <SkipBack className="w-3.5 h-3.5" /> PREV
                </button>
                <button
                  type="button"
                  aria-label={media.isPlaying ? '暂停当前曲目' : '播放当前曲目'}
                  onClick={() => onMediaCommand('toggle')}
                  className="px-3.5 py-1.5 border cursor-pointer flex items-center gap-1 text-xs mono-num font-semibold"
                  style={{
                    borderColor: 'var(--m-cyan)',
                    backgroundColor: 'var(--m-cyan)',
                    color: '#09090B',
                  }}
                >
                  {media.isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> PAUSE
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> PLAY
                    </>
                  )}
                </button>
                <button
                  type="button"
                  aria-label="下一首曲目"
                  onClick={() => onMediaCommand('next')}
                  className="px-2.5 py-1.5 border cursor-pointer flex items-center gap-1 text-xs mono-num"
                  style={{ borderColor: 'var(--m-grid-line)' }}
                >
                  NEXT <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2 mono-num text-xs">
                <span style={{ color: 'var(--m-text-3)' }}>VOL</span>
                <input
                  type="range"
                  aria-label="主音量调节"
                  min={0}
                  max={100}
                  value={media.volume}
                  onChange={(e) => onMediaCommand('volume', Number(e.target.value))}
                  className="w-24 h-1 accent-cyan-400 cursor-pointer"
                />
                <span className="w-8 text-right">{media.volume}%</span>
              </div>
            </div>
          </div>

          {/* Preset Track Quick Push & Host Bridge Scripts */}
          <div className="border-t pt-3 space-y-2" style={{ borderColor: 'var(--m-row-line)' }}>
            <div className="flex items-center justify-between text-[11px] mono-num">
              <span style={{ color: 'var(--m-text-2)' }}>快捷曲目模拟推流 / 反向指令队列 ({pendingCommands.length})</span>
              <div className="flex items-center gap-1.5">
                <a
                  href="/api/bridge/linux-mpris.sh"
                  download="linux-mpris.sh"
                  className="px-2 py-0.5 border text-[10px] flex items-center gap-1"
                  style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-cyan)' }}
                >
                  <Download className="w-3 h-3" /> Linux MPRIS
                </a>
                <a
                  href="/api/bridge/windows-smtc.ps1"
                  download="windows-smtc.ps1"
                  className="px-2 py-0.5 border text-[10px] flex items-center gap-1"
                  style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-cyan)' }}
                >
                  <Download className="w-3 h-3" /> Win SMTC
                </a>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {MOCK_PLAYLIST.map((tr, idx) => (
                <button
                  key={tr.title}
                  type="button"
                  onClick={() => onPushMediaPreset(idx)}
                  className="p-2 border text-left cursor-pointer"
                  style={{
                    borderColor:
                      media.title === tr.title ? 'var(--m-cyan)' : 'var(--m-grid-line)',
                    backgroundColor: 'var(--m-tile-hover)',
                  }}
                >
                  <div className="text-xs font-medium truncate">{tr.title}</div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--m-text-3)' }}>
                    {tr.artist}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // 4. Telemetry or Sparkline: 60-Frame High-Precision SVG Curve
    if (slot.type === 'telemetry' || slot.type === 'sparkline') {
      const cpuSeries = telemetry.history.map((p) => p.cpu);
      const memSeries = telemetry.history.map((p) => p.memory);
      const cpuSvg = buildChartSvg(cpuSeries, 0, 100);
      const memSvg = buildChartSvg(memSeries, 0, 100);
      const peakCpu = cpuSeries.length ? Math.max(...cpuSeries) : telemetry.current.cpu;
      const minCpu = cpuSeries.length ? Math.min(...cpuSeries) : telemetry.current.cpu;
      const avgCpu = cpuSeries.length
        ? cpuSeries.reduce((a, b) => a + b, 0) / cpuSeries.length
        : telemetry.current.cpu;

      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs mono-num">
            <span style={{ color: 'var(--m-cyan)' }}>
              TELEMETRY 60-FRAME WINDOW // {telemetry.current.hostname}
            </span>
            <span style={{ color: 'var(--m-text-2)' }}>
              MIN {minCpu.toFixed(1)}% · AVG {avgCpu.toFixed(1)}% · PEAK {peakCpu.toFixed(1)}%
            </span>
          </div>

          <div
            className="border p-2"
            style={{
              borderColor: 'var(--m-grid-line)',
              backgroundColor: 'var(--m-tile-hover)',
            }}
          >
            <svg className="w-full h-36 block" viewBox="0 0 520 140" preserveAspectRatio="none">
              <polygon fill="rgba(6, 182, 212, 0.18)" points={cpuSvg.area} />
              <polyline
                fill="none"
                stroke="var(--m-cyan)"
                strokeWidth="1.8"
                vectorEffect="non-scaling-stroke"
                points={cpuSvg.line}
              />
              <polyline
                fill="none"
                stroke="var(--m-emerald)"
                strokeWidth="1.3"
                vectorEffect="non-scaling-stroke"
                points={memSvg.line}
              />
            </svg>
            <div className="flex items-center justify-between text-[10px] mono-num mt-1" style={{ color: 'var(--m-text-3)' }}>
              <span>■ 青线: CPU 负载 ({telemetry.current.cpu.toFixed(1)}%)</span>
              <span>■ 绿线: 内存占用 ({telemetry.current.memory.toFixed(1)}%)</span>
              <span>核心温度: {telemetry.current.temp.toFixed(1)}°C</span>
            </div>
          </div>
        </div>
      );
    }

    // 5. Pomodoro & Shared Task Matrix
    if (slot.type === 'pomodoro_todo') {
      const liveRem = pomodoro.isRunning
        ? computePomodoroRemaining(pomodoro, clockNow.getTime()).remainingSec
        : pomodoro.remainingSec;

      const handleCreateTask = (e: React.FormEvent) => {
        e.preventDefault();
        let raw = taskInput.trim();
        if (!raw) return;
        let prio: TaskPriority = 'normal';
        if (raw.startsWith('!') || raw.startsWith('！')) {
          prio = 'urgent';
          raw = raw.slice(1).trim();
        } else if (raw.startsWith('^')) {
          prio = 'high';
          raw = raw.slice(1).trim();
        }
        if (raw) {
          onAddTask(raw, prio);
          setTaskInput('');
        }
      };

      return (
        <div className="space-y-3">
          {/* Timer Bar */}
          <div
            className="p-3 border flex flex-wrap items-center justify-between gap-3"
            style={{
              borderColor: 'var(--m-grid-line)',
              backgroundColor: 'var(--m-tile-hover)',
            }}
          >
            <div>
              <div className="text-[10px] mono-num" style={{ color: 'var(--m-cyan)' }}>
                POMODORO SYNC // {POMODORO_PRESETS[pomodoro.mode].label} · 已完成 {pomodoro.completedSessions} 轮
              </div>
              <div className="mono-num text-3xl font-bold mt-0.5">
                {formatDuration(liveRem)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mono-num text-xs">
              <button
                type="button"
                onClick={() => onPomodoroAction({ type: 'toggle' })}
                className="px-3 py-1.5 border font-semibold cursor-pointer"
                style={{
                  borderColor: 'var(--m-cyan)',
                  backgroundColor: 'var(--m-cyan)',
                  color: '#09090B',
                }}
              >
                {pomodoro.isRunning ? '暂停计时' : '开始专注'}
              </button>
              <button
                type="button"
                onClick={() => onPomodoroAction({ type: 'reset' })}
                className="px-2.5 py-1.5 border cursor-pointer"
                style={{ borderColor: 'var(--m-grid-line)' }}
              >
                重置
              </button>
              {(['focus', 'short_break', 'long_break'] as PomodoroMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onPomodoroAction({ type: 'set_mode', mode: m })}
                  className="px-2 py-1.5 border text-[11px] cursor-pointer"
                  style={{
                    borderColor:
                      pomodoro.mode === m ? 'var(--m-cyan)' : 'var(--m-grid-line)',
                    color: pomodoro.mode === m ? 'var(--m-cyan)' : 'var(--m-text-2)',
                  }}
                >
                  {POMODORO_PRESETS[m].minutes}m
                </button>
              ))}
            </div>
          </div>

          {/* Add Task Form */}
          <form onSubmit={handleCreateTask} className="flex items-center gap-1.5">
            <input
              type="text"
              aria-label="新增局域网共享任务"
              value={taskInput}
              onChange={(e) => setTaskInput(e.target.value)}
              placeholder="输入共享待办 (!紧急 ^高优)..."
              className="flex-1 px-2.5 py-1.5 border bg-transparent text-xs outline-none"
              style={{
                borderColor: 'var(--m-grid-line)',
                color: 'var(--m-text-1)',
              }}
            />
            <button
              type="submit"
              className="px-3 py-1.5 border text-xs mono-num cursor-pointer shrink-0"
              style={{
                borderColor: 'var(--m-cyan)',
                color: 'var(--m-cyan)',
              }}
            >
              + 添加任务
            </button>
          </form>

          {/* Task List */}
          <div
            className="max-h-48 overflow-y-auto border"
            style={{ borderColor: 'var(--m-grid-line)' }}
          >
            {tasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center gap-2 px-2.5 py-1.5 border-b text-xs"
                style={{
                  borderColor: 'var(--m-row-line)',
                  backgroundColor:
                    pomodoro.focusedTaskId === t.id ? 'var(--m-tile-active)' : 'transparent',
                }}
              >
                <button
                  type="button"
                  onClick={() => onPomodoroAction({ type: 'focus_task', taskId: t.id })}
                  className="mono-num text-[11px] font-semibold cursor-pointer shrink-0"
                  style={{ color: 'var(--m-cyan)' }}
                >
                  {t.id}
                </button>
                <span className="truncate flex-1">{t.title}</span>
                <button
                  type="button"
                  onClick={() => onCycleTaskStatus(t.id)}
                  className="mono-num text-[10px] px-1.5 py-0.5 border cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--m-grid-line)' }}
                >
                  {t.status.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => onArchiveTask(t.id)}
                  className="mono-num text-[10px] px-1.5 py-0.5 border cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-emerald)' }}
                >
                  归档
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 6. Schedule Timeline Editor
    if (slot.type === 'schedule') {
      const handleAddSch = (e: React.FormEvent) => {
        e.preventDefault();
        if (!schTitle.trim()) return;
        onAddScheduleItem(schTime, schCode, schTitle.trim());
        setSchTitle('');
      };

      return (
        <div className="space-y-3">
          <div className="text-xs mono-num" style={{ color: 'var(--m-cyan)' }}>
            TIMELINE SCHEDULE // 全网副屏共享日程编排
          </div>
          <form onSubmit={handleAddSch} className="grid grid-cols-12 gap-1.5">
            <input
              type="time"
              aria-label="日程时间"
              value={schTime}
              onChange={(e) => setSchTime(e.target.value)}
              className="col-span-3 px-2 py-1.5 border bg-transparent text-xs mono-num"
              style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-text-1)' }}
            />
            <input
              type="text"
              aria-label="日程代号"
              maxLength={6}
              value={schCode}
              onChange={(e) => setSchCode(e.target.value.toUpperCase())}
              placeholder="SYNC"
              className="col-span-2 px-2 py-1.5 border bg-transparent text-xs mono-num"
              style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-text-1)' }}
            />
            <input
              type="text"
              aria-label="日程事项名称"
              value={schTitle}
              onChange={(e) => setSchTitle(e.target.value)}
              placeholder="新增日程节点..."
              className="col-span-5 px-2 py-1.5 border bg-transparent text-xs"
              style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-text-1)' }}
            />
            <button
              type="submit"
              className="col-span-2 px-2 py-1.5 border text-xs mono-num cursor-pointer"
              style={{ borderColor: 'var(--m-cyan)', color: 'var(--m-cyan)' }}
            >
              添加
            </button>
          </form>
          <div className="max-h-52 overflow-y-auto border" style={{ borderColor: 'var(--m-grid-line)' }}>
            {schedule.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-1.5 border-b text-xs"
                style={{ borderColor: 'var(--m-row-line)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="mono-num font-semibold" style={{ color: 'var(--m-cyan)' }}>
                    {item.time}
                  </span>
                  <span
                    className="mono-num text-[10px] px-1 border"
                    style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-text-3)' }}
                  >
                    {item.code}
                  </span>
                  <span className="truncate">{item.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveScheduleItem(item.id)}
                  className="text-[10px] mono-num px-1.5 py-0.5 border cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-text-3)' }}
                >
                  移除
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 7. KV Card & Shared Quick Memo
    if (slot.type === 'kv_card') {
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs mono-num">
            <span style={{ color: 'var(--m-cyan)' }}>LAN QUICK MEMO // 跨屏共享速记便签</span>
            {memoSavedHint && (
              <span style={{ color: 'var(--m-emerald)' }}>已同步至所有副屏</span>
            )}
          </div>
          <textarea
            aria-label="跨屏共享速记便签"
            rows={4}
            value={memoDraft}
            onChange={(e) => setMemoDraft(e.target.value)}
            className="w-full p-2.5 border bg-transparent text-xs leading-relaxed outline-none"
            style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-text-1)' }}
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onSaveQuickMemo(memoDraft);
                setMemoSavedHint(true);
                setTimeout(() => setMemoSavedHint(false), 1600);
              }}
              className="px-3 py-1.5 border text-xs mono-num cursor-pointer"
              style={{
                borderColor: 'var(--m-cyan)',
                backgroundColor: 'var(--m-cyan)',
                color: '#09090B',
              }}
            >
              保存并同步全网副屏
            </button>
            <button
              type="button"
              disabled={pushingSlot}
              onClick={async () => {
                setPushingSlot(true);
                await onPushSampleToSlot(slot);
                setPushingSlot(false);
              }}
              className="px-3 py-1.5 border text-xs mono-num cursor-pointer"
              style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-cyan)' }}
            >
              ↗ 推送示例 KV JSON
            </button>
          </div>
        </div>
      );
    }

    // 8. Generic Push Slots (focus, metric, status_grid, event_stream, semantic_list)
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs mono-num" style={{ color: 'var(--m-cyan)' }}>
            LIVE DATA SNAPSHOT // 当前槽位数据快照
          </div>
          <button
            type="button"
            disabled={pushingSlot}
            onClick={async () => {
              setPushingSlot(true);
              await onPushSampleToSlot(slot);
              setPushingSlot(false);
            }}
            className="px-2.5 py-1 border text-[11px] mono-num cursor-pointer"
            style={{ borderColor: 'var(--m-cyan)', color: 'var(--m-cyan)' }}
          >
            {pushingSlot ? '推送中...' : '↗ 向此槽位推送测试数据'}
          </button>
        </div>
        <pre
          className="p-3 border text-[11px] mono-num overflow-x-auto max-h-60"
          style={{
            borderColor: 'var(--m-grid-line)',
            backgroundColor: 'var(--m-tile-hover)',
            color: 'var(--m-text-2)',
          }}
        >
          {slot.data
            ? JSON.stringify(slot.data, null, 2)
            : '// STANDBY: 当前槽位尚未收到外部推送数据，严格保持零假数据待机态。\n// 可点击右上方「↗ 向此槽位推送测试数据」或执行右侧 curl 命令即刻点亮。'}
        </pre>
      </div>
    );
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6"
      style={{ backgroundColor: 'rgba(0,0,0,0.74)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${slot.title} 展开视图`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1040px] max-h-[88vh] flex flex-col border overflow-hidden"
        style={{
          backgroundColor: 'var(--m-tile-bg)',
          borderColor: 'var(--m-cyan)',
        }}
      >
        {/* Top Header */}
        <div
          className="flex items-center justify-between gap-2 px-4 py-2.5 border-b mono-num shrink-0"
          style={{
            borderColor: 'var(--m-grid-line)',
            backgroundColor: 'var(--m-tile-hover)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="px-1.5 py-0.5 text-[10px] font-bold shrink-0"
              style={{ backgroundColor: 'var(--m-cyan)', color: '#09090B' }}
            >
              EXPANDED VIEW
            </span>
            <span className="text-xs font-semibold truncate">{slot.title}</span>
            <span
              className="hidden sm:inline text-[10px] truncate"
              style={{ color: 'var(--m-text-3)' }}
            >
              TYPE: {slot.type} · {meta.expandLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onReplaceSlotInManager(slot.id)}
              className="px-2.5 py-1 border text-[11px] cursor-pointer"
              style={{
                borderColor: 'var(--m-grid-line)',
                color: 'var(--m-cyan)',
              }}
            >
              替换此槽位瓦片
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 border text-[11px] cursor-pointer"
              style={{
                borderColor: 'var(--m-grid-line)',
                color: 'var(--m-text-1)',
              }}
            >
              关闭 [ESC]
            </button>
          </div>
        </div>

        {/* 12-Column Hairline Split Body */}
        <div
          className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12"
          style={{ backgroundColor: 'var(--m-grid-line)', gap: '1px' }}
        >
          <div
            className="md:col-span-7 p-4 flex flex-col justify-between"
            style={{ backgroundColor: 'var(--m-tile-bg)' }}
          >
            {renderLeftWorkspace()}
          </div>

          <div
            className="md:col-span-5 p-4 flex flex-col justify-between mono-num text-xs space-y-4"
            style={{ backgroundColor: 'var(--m-tile-bg)' }}
          >
            <div className="space-y-2.5">
              <div className="font-semibold" style={{ color: 'var(--m-text-2)' }}>
                SLOT METADATA // 槽位配置
              </div>
              <div
                className="flex justify-between py-1.5 border-b"
                style={{ borderColor: 'var(--m-row-line)' }}
              >
                <span style={{ color: 'var(--m-text-3)' }}>SLOT ID</span>
                <span>{slot.id}</span>
              </div>
              <div
                className="flex justify-between py-1.5 border-b"
                style={{ borderColor: 'var(--m-row-line)' }}
              >
                <span style={{ color: 'var(--m-text-3)' }}>GRID POS</span>
                <span>
                  x:{slot.x} y:{slot.y} · span {slot.w}×{slot.h}
                </span>
              </div>
              <div
                className="flex justify-between py-1.5 border-b gap-2"
                style={{ borderColor: 'var(--m-row-line)' }}
              >
                <span className="shrink-0" style={{ color: 'var(--m-text-3)' }}>
                  DATA SOURCE
                </span>
                <span className="truncate" style={{ color: 'var(--m-cyan)' }}>
                  {slot.source}
                </span>
              </div>
              <div
                className="flex items-center justify-between py-1.5 border-b gap-2"
                style={{ borderColor: 'var(--m-row-line)' }}
              >
                <span style={{ color: 'var(--m-text-3)' }}>ALERT STATE</span>
                <div className="flex items-center gap-1">
                  {(['normal', 'warning', 'critical'] as AlertLevel[]).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => onUpdateSlotAlert(slot.id, lv)}
                      className="px-1.5 py-0.5 border text-[10px] cursor-pointer"
                      style={{
                        borderColor:
                          slot.alert === lv
                            ? lv === 'critical'
                              ? 'var(--m-red)'
                              : lv === 'warning'
                                ? 'var(--m-amber)'
                                : 'var(--m-cyan)'
                            : 'var(--m-grid-line)',
                        color:
                          slot.alert === lv
                            ? lv === 'critical'
                              ? 'var(--m-red)'
                              : lv === 'warning'
                                ? 'var(--m-amber)'
                                : 'var(--m-cyan)'
                            : 'var(--m-text-3)',
                      }}
                    >
                      {lv.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px]" style={{ color: 'var(--m-text-3)' }}>
                  LAN PUSH EXAMPLE // 局域网直推此槽位
                </span>
                <button
                  type="button"
                  onClick={() => copyText('slot-curl', curlCmd)}
                  className="px-2 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: 'var(--m-grid-line)', color: 'var(--m-cyan)' }}
                >
                  {copiedKey === 'slot-curl' ? (
                    <>
                      <Check className="w-3 h-3" /> 已复制
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> 复制命令
                    </>
                  )}
                </button>
              </div>
              <pre
                className="p-2.5 border text-[10px] overflow-x-auto leading-relaxed"
                style={{
                  borderColor: 'var(--m-grid-line)',
                  backgroundColor: 'var(--m-tile-hover)',
                  color: 'var(--m-cyan)',
                }}
              >
                {curlCmd}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
