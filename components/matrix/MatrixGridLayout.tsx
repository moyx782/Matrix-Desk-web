'use client';

import React, { useEffect, useState } from 'react';
import {
  ClockAnchorTile,
  DeviceInfoTile,
  EventStreamTile,
  FocusSummaryTile,
  GuideTile,
  KvCardTile,
  MetricVelocityTile,
  ScheduleTimelineTile,
  SemanticListTile,
  SparklineTrendTile,
  StatusGridTile,
} from './tiles/CoreBuiltInTiles';
import { DeviceTelemetryTile } from './tiles/DeviceTelemetryTile';
import { NowPlayingTile } from './tiles/NowPlayingTile';
import { PomodoroTodoTile } from './tiles/PomodoroTodoTile';
import type {
  AlertLevel,
  BusEventItem,
  FeatureSettings,
  MatrixTaskItem,
  MediaControlAction,
  MediaTrackState,
  PomodoroMode,
  PomodoroState,
  SceneConfig,
  ScheduleItem,
  SyncMode,
  TaskPriority,
  TelemetryState,
  TileSlot,
} from '@/lib/matrix-types';

interface MatrixGridLayoutProps {
  scene: SceneConfig;
  features: FeatureSettings;
  telemetry: TelemetryState;
  media: MediaTrackState;
  tasks: MatrixTaskItem[];
  archivedCompletedCount: number;
  schedule: ScheduleItem[];
  pomodoro: PomodoroState;
  quickMemo: string;
  eventLog: BusEventItem[];
  onlineScreens: number;
  sseStatus: 'connected' | 'reconnecting';
  authRequired: boolean;
  initialServerTime: number;
  wakeLockActive: boolean;
  isFullscreen: boolean;
  syncMode: SyncMode;
  pulsedSlotId: string | null;
  pulsedAt: number;
  onExpandSlot: (slotId: string) => void;
  onOpenManager: () => void;
  onToggleFullscreen: () => void;
  onMediaCommand: (action: MediaControlAction, value?: number) => void;
  onPomodoroAction: (action: {
    type: 'start' | 'pause' | 'toggle' | 'reset' | 'set_mode' | 'focus_task';
    mode?: PomodoroMode;
    minutes?: number;
    taskId?: string;
  }) => void;
  onAddTask: (title: string, priority: TaskPriority) => void;
  onCycleTaskStatus: (taskId: string) => void;
  onArchiveTask: (taskId: string) => void;
}

const PIXEL_SHIFT_OFFSETS: Array<[number, number]> = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
];

export function MatrixGridLayout({
  scene,
  features,
  telemetry,
  media,
  tasks,
  archivedCompletedCount,
  schedule,
  pomodoro,
  quickMemo,
  eventLog,
  onlineScreens,
  sseStatus,
  authRequired,
  initialServerTime,
  wakeLockActive,
  isFullscreen,
  syncMode,
  pulsedSlotId,
  pulsedAt,
  onExpandSlot,
  onOpenManager,
  onToggleFullscreen,
  onMediaCommand,
  onPomodoroAction,
  onAddTask,
  onCycleTaskStatus,
  onArchiveTask,
}: MatrixGridLayoutProps) {
  const [shiftIdx, setShiftIdx] = useState(0);

  useEffect(() => {
    if (!features.oledPixelShift) return;
    const id = setInterval(() => {
      setShiftIdx((prev) => (prev + 1) % PIXEL_SHIFT_OFFSETS.length);
    }, 45_000);
    return () => clearInterval(id);
  }, [features.oledPixelShift]);

  const [dx, dy] = features.oledPixelShift
    ? PIXEL_SHIFT_OFFSETS[shiftIdx]
    : [0, 0];

  const syncModeLabel = syncMode === 'locked' ? '本机锁定' : '全局跟随';
  const hasEventStreamSlot = scene.slots.some((s) => s.type === 'event_stream');

  const resolveSlotAlert = (slot: TileSlot): AlertLevel => {
    if (!features.alertBorderEnabled) return 'normal';
    if (slot.alert === 'critical' || slot.alert === 'warning') {
      return slot.alert;
    }
    if (slot.type === 'telemetry' || slot.source === 'lan://telemetry-spark') {
      if (
        telemetry.current.cpu >= features.alertThresholdCpu ||
        telemetry.current.temp >= features.alertThresholdTemp
      ) {
        return 'critical';
      }
      if (
        telemetry.current.cpu >= features.alertThresholdCpu - 10 ||
        telemetry.current.temp >= features.alertThresholdTemp - 8
      ) {
        return 'warning';
      }
    }
    return 'normal';
  };

  const renderSlotContent = (slot: TileSlot) => {
    switch (slot.type) {
      case 'clock':
        return (
          <ClockAnchorTile
            initialServerTime={initialServerTime}
            sseStatus={sseStatus}
            onlineScreens={onlineScreens}
            oledPixelShift={features.oledPixelShift}
            wakeLockActive={wakeLockActive}
            isFullscreen={isFullscreen}
            syncModeLabel={syncModeLabel}
            onToggleFullscreen={onToggleFullscreen}
            onOpenManager={onOpenManager}
          />
        );
      case 'device_info':
        return (
          <DeviceInfoTile
            slot={slot}
            telemetry={telemetry}
            onlineScreens={onlineScreens}
            wakeLockActive={wakeLockActive}
            authRequired={authRequired}
          />
        );
      case 'guide':
        return <GuideTile slot={slot} />;
      case 'focus':
        return (
          <FocusSummaryTile
            slot={slot}
            dataSourceMode={features.dataSourceMode}
            onOpenManager={onOpenManager}
          />
        );
      case 'metric':
        return (
          <MetricVelocityTile
            slot={slot}
            tasks={tasks}
            archivedCompletedCount={archivedCompletedCount}
            dataSourceMode={features.dataSourceMode}
            onOpenManager={onOpenManager}
          />
        );
      case 'status_grid':
        return (
          <StatusGridTile
            slot={slot}
            telemetry={telemetry}
            onlineScreens={onlineScreens}
            sseStatus={sseStatus}
            dataSourceMode={features.dataSourceMode}
            onOpenManager={onOpenManager}
          />
        );
      case 'sparkline':
        return (
          <SparklineTrendTile
            slot={slot}
            telemetry={telemetry}
            dataSourceMode={features.dataSourceMode}
            onOpenManager={onOpenManager}
          />
        );
      case 'event_stream':
        return (
          <EventStreamTile
            slot={slot}
            eventLog={eventLog}
            dataSourceMode={features.dataSourceMode}
            onOpenManager={onOpenManager}
          />
        );
      case 'semantic_list':
        return (
          <SemanticListTile
            slot={slot}
            dataSourceMode={features.dataSourceMode}
            onOpenManager={onOpenManager}
          />
        );
      case 'kv_card':
        return (
          <KvCardTile
            slot={slot}
            quickMemo={quickMemo}
            dataSourceMode={features.dataSourceMode}
            onOpenManager={onOpenManager}
          />
        );
      case 'schedule':
        return (
          <ScheduleTimelineTile
            slot={slot}
            schedule={schedule}
            initialServerTime={initialServerTime}
          />
        );
      case 'now_playing':
        return (
          <NowPlayingTile
            slot={slot}
            media={media}
            onMediaCommand={onMediaCommand}
          />
        );
      case 'telemetry':
        return <DeviceTelemetryTile slot={slot} telemetry={telemetry} />;
      case 'pomodoro_todo':
        return (
          <PomodoroTodoTile
            slot={slot}
            pomodoro={pomodoro}
            tasks={tasks}
            onPomodoroAction={onPomodoroAction}
            onAddTask={onAddTask}
            onCycleTaskStatus={onCycleTaskStatus}
            onArchiveTask={onArchiveTask}
          />
        );
      default:
        return (
          <KvCardTile
            slot={slot}
            quickMemo={quickMemo}
            dataSourceMode={features.dataSourceMode}
            onOpenManager={onOpenManager}
          />
        );
    }
  };

  return (
    <main
      aria-label={`矩阵看板 · ${scene.name}`}
      className="matrix-grid matrix-main-grid w-screen h-screen relative"
      style={{
        gridTemplateColumns: `repeat(${scene.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${scene.rows}, minmax(0, 1fr))`,
        transform:
          dx !== 0 || dy !== 0 ? `translate(${dx}px, ${dy}px)` : undefined,
      }}
    >
      {scene.slots.map((slot) => {
        const effectiveAlert = resolveSlotAlert(slot);
        const alertClass =
          effectiveAlert === 'critical'
            ? 'alert-critical'
            : effectiveAlert === 'warning'
              ? 'alert-warning'
              : '';
        const isPulsing =
          pulsedAt > 0 && (pulsedSlotId === slot.id || pulsedSlotId === '*');

        return (
          <section
            key={`${slot.id}-${isPulsing ? pulsedAt : 0}`}
            aria-label={slot.title}
            data-slot-id={slot.id}
            data-slot-type={slot.type}
            onClick={() => onExpandSlot(slot.id)}
            className={`m-tile cursor-pointer ${alertClass} ${
              isPulsing ? 'm-pulse' : ''
            }`}
            style={
              {
                gridColumn: `${slot.x} / span ${slot.w}`,
                gridRow: `${slot.y} / span ${slot.h}`,
                '--p-span': slot.pSpan ?? 6,
                '--p-min-h': `${slot.pMinH ?? (slot.h >= 4 ? 230 : 144)}px`,
              } as React.CSSProperties
            }
          >
            {renderSlotContent(slot)}

            {/* Keyboard & assistive-tech accessible expand trigger without nested button issues */}
            <button
              type="button"
              aria-label={`展开 ${slot.title} 详情面板`}
              onClick={(e) => {
                e.stopPropagation();
                onExpandSlot(slot.id);
              }}
              className="sr-only focus:not-sr-only focus:absolute focus:bottom-1.5 focus:right-1.5 focus:z-30 focus:px-1.5 focus:py-0.5 focus:text-[10px] mono-num border"
              style={{
                borderColor: 'var(--m-cyan)',
                backgroundColor: 'var(--m-tile-bg)',
                color: 'var(--m-cyan)',
              }}
            >
              展开详情
            </button>
          </section>
        );
      })}

      {/* Fallback SYS [?] corner trigger when current scene has no event_stream slot */}
      {!hasEventStreamSlot && (
        <button
          type="button"
          onClick={onOpenManager}
          className="fixed bottom-2 right-2 z-30 px-2 py-1 border text-[10px] mono-num cursor-pointer"
          style={{
            borderColor: 'var(--m-grid-line)',
            backgroundColor: 'var(--m-tile-bg)',
            color: 'var(--m-cyan)',
          }}
        >
          SYS [?]
        </button>
      )}
    </main>
  );
}
