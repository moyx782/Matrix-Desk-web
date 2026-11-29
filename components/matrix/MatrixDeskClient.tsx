'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  MOCK_PLAYLIST,
  resolveEffectiveScene,
  TILE_REGISTRY,
} from '@/lib/matrix-logic';
import type {
  AlertLevel,
  BusEventItem,
  FeatureSettings,
  InitialSyncPayload,
  MatrixPersistedStore,
  MatrixTaskItem,
  MediaControlAction,
  MediaControlCommand,
  MediaTrackState,
  PomodoroMode,
  SceneConfig,
  ScheduleItem,
  SyncMode,
  TaskPriority,
  TaskStatus,
  TelemetryState,
  TileSlot,
} from '@/lib/matrix-types';
import { ExpandedTileOverlay } from './ExpandedTileOverlay';
import { ManagerDrawer, type ManagerTabId } from './ManagerDrawer';
import { MatrixGridLayout } from './MatrixGridLayout';

const LOCAL_SYNC_STORAGE_KEY = 'matrix_desk_sync_pref_v2';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface MatrixDeskClientProps {
  initialData: InitialSyncPayload;
}

export function MatrixDeskClient({ initialData }: MatrixDeskClientProps) {
  const [store, setStore] = useState<MatrixPersistedStore>(initialData.store);
  const [telemetry, setTelemetry] = useState<TelemetryState>(
    initialData.telemetry
  );
  const [media, setMedia] = useState<MediaTrackState>(initialData.media);
  const [pendingCommands, setPendingCommands] = useState<MediaControlCommand[]>(
    initialData.pendingCommands
  );
  const [onlineScreens, setOnlineScreens] = useState<number>(
    initialData.onlineScreens
  );
  const [sseStatus, setSseStatus] = useState<'connected' | 'reconnecting'>(
    'connected'
  );

  // Local per-device sync preference (Follow Global vs Pin Lock)
  const [syncMode, setSyncMode] = useState<SyncMode>('follow');
  const [lockedSceneId, setLockedSceneId] = useState<string | null>(null);

  // UI overlays & drawer state
  const [expandedSlotId, setExpandedSlotId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<ManagerTabId>('widgets');
  const [drawerSlotId, setDrawerSlotId] = useState<string | null>(null);

  // Pulse visual feedback on incoming HTTP push
  const [pulsedSlotId, setPulsedSlotId] = useState<string | null>(null);
  const [pulsedAt, setPulsedAt] = useState<number>(0);

  // Browser hardware capabilities (hydrated deterministically post-mount)
  const [wakeLockSupported, setWakeLockSupported] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedLanHost, setSelectedLanHost] = useState<string>(
    initialData.hostHints[0] || '192.168.1.100'
  );
  const [windowOrigin, setWindowOrigin] = useState<string>(
    `http://${initialData.hostHints[0] || '192.168.1.100'}:3000`
  );

  const wakeSentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const wantWakeLockRef = useRef(false);

  // Hydrate browser-only capabilities & local pin-lock preference
  useEffect(() => {
    const t = setTimeout(() => {
      setWindowOrigin(window.location.origin);
      setWakeLockSupported(
        typeof navigator !== 'undefined' && 'wakeLock' in navigator
      );
      setIsFullscreen(Boolean(document.fullscreenElement));

      try {
        const raw = window.localStorage.getItem(LOCAL_SYNC_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            syncMode?: SyncMode;
            lockedSceneId?: string | null;
          };
          if (parsed.syncMode === 'locked' || parsed.syncMode === 'follow') {
            setSyncMode(parsed.syncMode);
          }
          if (typeof parsed.lockedSceneId === 'string') {
            setLockedSceneId(parsed.lockedSceneId);
          }
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      clearTimeout(t);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  // Persist local sync preference
  const saveLocalSyncPref = useCallback(
    (nextMode: SyncMode, nextLockedId: string | null) => {
      setSyncMode(nextMode);
      setLockedSceneId(nextLockedId);
      try {
        window.localStorage.setItem(
          LOCAL_SYNC_STORAGE_KEY,
          JSON.stringify({
            syncMode: nextMode,
            lockedSceneId: nextLockedId,
          })
        );
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  // SSE Multi-Screen Real-Time Bus
  useEffect(() => {
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      es = new EventSource('/api/stream');

      es.onopen = () => {
        if (!unmounted) setSseStatus('connected');
      };

      es.addEventListener('init', (ev: MessageEvent) => {
        try {
          const data = JSON.parse(ev.data) as InitialSyncPayload;
          setStore(data.store);
          setTelemetry(data.telemetry);
          setMedia(data.media);
          setPendingCommands(data.pendingCommands);
          setOnlineScreens(data.onlineScreens);
          setSseStatus('connected');
        } catch {
          // Ignore malformed frame
        }
      });

      es.addEventListener('telemetry', (ev: MessageEvent) => {
        try {
          const nextTel = JSON.parse(ev.data) as TelemetryState;
          setTelemetry(nextTel);
        } catch {
          // Ignore malformed frame
        }
      });

      es.addEventListener('media', (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(ev.data) as {
            media: MediaTrackState;
            pendingCommands: MediaControlCommand[];
          };
          setMedia(payload.media);
          if (Array.isArray(payload.pendingCommands)) {
            setPendingCommands(payload.pendingCommands);
          }
        } catch {
          // Ignore malformed frame
        }
      });

      es.addEventListener('scenes_updated', (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(ev.data) as {
            store: MatrixPersistedStore;
            onlineScreens?: number;
            pulsedSlotId?: string;
            pulsedAt?: number;
          };
          if (payload.store) setStore(payload.store);
          if (typeof payload.onlineScreens === 'number') {
            setOnlineScreens(payload.onlineScreens);
          }
          if (payload.pulsedAt) {
            setPulsedSlotId(payload.pulsedSlotId || '*');
            setPulsedAt(payload.pulsedAt);
          }
        } catch {
          // Ignore malformed frame
        }
      });

      es.addEventListener('event_bus', (ev: MessageEvent) => {
        try {
          const item = JSON.parse(ev.data) as BusEventItem;
          setStore((prev) => ({
            ...prev,
            eventLog: [...prev.eventLog, item].slice(-32),
          }));
        } catch {
          // Ignore malformed frame
        }
      });

      es.addEventListener('presence', (ev: MessageEvent) => {
        try {
          const payload = JSON.parse(ev.data) as { onlineScreens: number };
          if (typeof payload.onlineScreens === 'number') {
            setOnlineScreens(payload.onlineScreens);
          }
        } catch {
          // Ignore malformed frame
        }
      });

      es.onerror = () => {
        if (unmounted) return;
        setSseStatus('reconnecting');
        es?.close();
        retryTimer = setTimeout(connect, 2200);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, []);

  // Keyboard (? / Escape) and 3-finger touch gesture
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        (e.target as HTMLElement | null)?.isContentEditable;

      if (e.key === 'Escape') {
        if (expandedSlotId) {
          setExpandedSlotId(null);
        } else if (drawerOpen) {
          setDrawerOpen(false);
        }
        return;
      }

      if (!inEditable && e.key === '?') {
        e.preventDefault();
        setDrawerOpen((prev) => !prev);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 3) {
        setDrawerOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('touchstart', onTouchStart);
    };
  }, [expandedSlotId, drawerOpen]);

  // Screen Wake Lock management
  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (type: 'screen') => Promise<WakeLockSentinelLike>;
        };
      };
      if (!nav.wakeLock) return false;
      const sentinel = await nav.wakeLock.request('screen');
      wakeSentinelRef.current = sentinel;
      wantWakeLockRef.current = true;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        if (!wantWakeLockRef.current) {
          setWakeLockActive(false);
        }
      });
      return true;
    } catch {
      setWakeLockActive(false);
      return false;
    }
  }, []);

  const handleToggleWakeLock = useCallback(async () => {
    if (wakeLockActive && wakeSentinelRef.current) {
      wantWakeLockRef.current = false;
      try {
        await wakeSentinelRef.current.release();
      } catch {
        // Ignore release error
      }
      wakeSentinelRef.current = null;
      setWakeLockActive(false);
      return;
    }
    await acquireWakeLock();
  }, [wakeLockActive, acquireWakeLock]);

  useEffect(() => {
    const onVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        wantWakeLockRef.current &&
        (!wakeSentinelRef.current || wakeSentinelRef.current.released)
      ) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [acquireWakeLock]);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen blocked by iframe policy
    }
  }, []);

  // Compute LAN base URL (replacing localhost/127.0.0.1 with selectedLanHost)
  const computedLanBaseUrl = React.useMemo(() => {
    try {
      const u = new URL(windowOrigin);
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
        u.hostname = selectedLanHost;
      }
      return u.origin;
    } catch {
      return `http://${selectedLanHost}:3000`;
    }
  }, [windowOrigin, selectedLanHost]);

  // Effective scene for this screen
  const activeScene: SceneConfig = resolveEffectiveScene(
    store.scenes,
    store.activeGlobalSceneId,
    syncMode,
    lockedSceneId
  );

  const expandedSlot: TileSlot | null = expandedSlotId
    ? activeScene.slots.find((s) => s.id === expandedSlotId) || null
    : null;

  // Server store mutation helper
  const patchStore = useCallback(async (patch: Record<string, unknown>) => {
    try {
      const res = await fetch('/api/scenes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          ok: boolean;
          store?: MatrixPersistedStore;
          onlineScreens?: number;
        };
        if (json.store) setStore(json.store);
        if (typeof json.onlineScreens === 'number') {
          setOnlineScreens(json.onlineScreens);
        }
      }
    } catch {
      // SSE reconnect will reconcile
    }
  }, []);

  const handleUpdateScene = useCallback(
    (updatedScene: SceneConfig) => {
      const nextScenes = store.scenes.map((sc) =>
        sc.id === updatedScene.id ? updatedScene : sc
      );
      setStore((prev) => ({ ...prev, scenes: nextScenes }));
      void patchStore({ scenes: nextScenes });
    },
    [store.scenes, patchStore]
  );

  const handleSelectScene = useCallback(
    (sceneId: string) => {
      if (syncMode === 'locked') {
        saveLocalSyncPref('locked', sceneId);
      } else {
        setStore((prev) => ({ ...prev, activeGlobalSceneId: sceneId }));
        void patchStore({ activeGlobalSceneId: sceneId });
      }
    },
    [syncMode, saveLocalSyncPref, patchStore]
  );

  const handleSetSyncMode = useCallback(
    (nextMode: SyncMode) => {
      if (nextMode === 'locked') {
        saveLocalSyncPref('locked', activeScene.id);
      } else {
        saveLocalSyncPref('follow', null);
      }
    },
    [activeScene.id, saveLocalSyncPref]
  );

  const handleCreateCustomScene = useCallback(
    (name: string) => {
      const id = `scene-custom-${Date.now().toString(36)}`;
      const cloned: SceneConfig = {
        ...activeScene,
        id,
        name,
        description: `基于「${activeScene.name}」创建的 12×8 自定义共享场景`,
        isPreset: false,
        slots: activeScene.slots.map((s) => ({ ...s })),
      };
      const nextScenes = [...store.scenes, cloned];
      setStore((prev) => ({
        ...prev,
        scenes: nextScenes,
        activeGlobalSceneId: syncMode === 'follow' ? id : prev.activeGlobalSceneId,
      }));
      if (syncMode === 'locked') {
        saveLocalSyncPref('locked', id);
        void patchStore({ scenes: nextScenes });
      } else {
        void patchStore({ scenes: nextScenes, activeGlobalSceneId: id });
      }
    },
    [activeScene, store.scenes, syncMode, saveLocalSyncPref, patchStore]
  );

  const handleDeleteCustomScene = useCallback(
    (sceneId: string) => {
      const target = store.scenes.find((s) => s.id === sceneId);
      if (!target || target.isPreset || store.scenes.length <= 1) return;
      const nextScenes = store.scenes.filter((s) => s.id !== sceneId);
      const nextGlobal =
        store.activeGlobalSceneId === sceneId
          ? nextScenes[0].id
          : store.activeGlobalSceneId;
      if (lockedSceneId === sceneId) {
        saveLocalSyncPref(syncMode, nextScenes[0].id);
      }
      setStore((prev) => ({
        ...prev,
        scenes: nextScenes,
        activeGlobalSceneId: nextGlobal,
      }));
      void patchStore({ scenes: nextScenes, activeGlobalSceneId: nextGlobal });
    },
    [
      store.scenes,
      store.activeGlobalSceneId,
      lockedSceneId,
      syncMode,
      saveLocalSyncPref,
      patchStore,
    ]
  );

  const handleUpdateFeatures = useCallback(
    (patch: Partial<FeatureSettings>) => {
      const nextFeatures = { ...store.features, ...patch };
      setStore((prev) => ({ ...prev, features: nextFeatures }));
      void patchStore({ features: nextFeatures });
    },
    [store.features, patchStore]
  );

  const handleMediaCommand = useCallback(
    async (action: MediaControlAction, value?: number) => {
      try {
        const res = await fetch('/api/control/media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action,
            value,
            sourceDevice: 'Matrix-Desk Web',
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            media?: MediaTrackState;
            pendingCommands?: MediaControlCommand[];
          };
          if (json.media) setMedia(json.media);
          if (Array.isArray(json.pendingCommands)) {
            setPendingCommands(json.pendingCommands);
          }
        }
      } catch {
        // Ignore transient network error
      }
    },
    []
  );

  const handlePushMediaPreset = useCallback(async (presetIndex: number) => {
    const tr = MOCK_PLAYLIST[presetIndex] || MOCK_PLAYLIST[0];
    try {
      const res = await fetch('/api/push/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: tr.title,
          artist: tr.artist,
          album: tr.album,
          coverUrl: tr.coverUrl,
          durationSec: tr.durationSec,
          positionSec: 0,
          isPlaying: true,
          sourcePlatform: 'LAN-PUSH',
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { media?: MediaTrackState };
        if (json.media) setMedia(json.media);
      }
    } catch {
      // Ignore error
    }
  }, []);

  const handlePomodoroAction = useCallback(
    (action: {
      type: 'start' | 'pause' | 'toggle' | 'reset' | 'set_mode' | 'focus_task';
      mode?: PomodoroMode;
      minutes?: number;
      taskId?: string;
    }) => {
      void patchStore({ pomodoroAction: action });
    },
    [patchStore]
  );

  const handleAddTask = useCallback(
    (title: string, priority: TaskPriority) => {
      const id = `LIN-${store.nextIssueNum}`;
      const newItem: MatrixTaskItem = {
        id,
        title,
        status: 'todo',
        priority,
        createdAt: Date.now(),
      };
      const nextTasks = [newItem, ...store.tasks];
      const nextNum = store.nextIssueNum + 1;
      setStore((prev) => ({
        ...prev,
        tasks: nextTasks,
        nextIssueNum: nextNum,
      }));
      void patchStore({
        tasks: nextTasks,
        nextIssueNum: nextNum,
        busEvent: {
          tag: 'NEW ',
          color: priority === 'urgent' ? 'red' : 'cyan',
          msg: `created ${id}: ${title}`,
        },
      });
    },
    [store.nextIssueNum, store.tasks, patchStore]
  );

  const handleCycleTaskStatus = useCallback(
    (taskId: string) => {
      const cycle: Record<TaskStatus, TaskStatus> = {
        todo: 'progress',
        progress: 'blocked',
        blocked: 'todo',
      };
      let nextStatusLabel = 'PROG';
      const nextTasks = store.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextSt = cycle[t.status];
        nextStatusLabel = nextSt.toUpperCase();
        return { ...t, status: nextSt };
      });
      setStore((prev) => ({ ...prev, tasks: nextTasks }));
      void patchStore({
        tasks: nextTasks,
        busEvent: {
          tag: 'FLOW',
          color: nextStatusLabel === 'BLOCKED' ? 'amber' : 'cyan',
          msg: `${taskId} transitioned → ${nextStatusLabel}`,
        },
      });
    },
    [store.tasks, patchStore]
  );

  const handleArchiveTask = useCallback(
    (taskId: string) => {
      const nextTasks = store.tasks.filter((t) => t.id !== taskId);
      const nextArchived = store.archivedCompletedCount + 1;
      const nextFocused =
        store.pomodoro.focusedTaskId === taskId
          ? nextTasks[0]?.id || ''
          : store.pomodoro.focusedTaskId;
      setStore((prev) => ({
        ...prev,
        tasks: nextTasks,
        archivedCompletedCount: nextArchived,
      }));
      void patchStore({
        tasks: nextTasks,
        archivedCompletedCount: nextArchived,
        ...(nextFocused !== store.pomodoro.focusedTaskId
          ? { pomodoroAction: { type: 'focus_task', taskId: nextFocused } }
          : {}),
        busEvent: {
          tag: 'DONE',
          color: 'emerald',
          msg: `${taskId} completed & archived`,
        },
      });
    },
    [
      store.tasks,
      store.archivedCompletedCount,
      store.pomodoro.focusedTaskId,
      patchStore,
    ]
  );

  const handleSaveQuickMemo = useCallback(
    (memo: string) => {
      setStore((prev) => ({ ...prev, quickMemo: memo }));
      void patchStore({
        quickMemo: memo,
        busEvent: {
          tag: 'MEMO',
          color: 'cyan',
          msg: 'shared quick memo updated across LAN screens',
        },
      });
    },
    [patchStore]
  );

  const handleAddScheduleItem = useCallback(
    (time: string, code: string, title: string) => {
      const [hhStr, mmStr] = time.split(':');
      const hh = Math.min(23, Math.max(0, Number(hhStr) || 9));
      const mm = Math.min(59, Math.max(0, Number(mmStr) || 0));
      const newItem: ScheduleItem = {
        id: `sch-${Date.now().toString(36)}`,
        time: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        minutes: hh * 60 + mm,
        code: (code || 'SYNC').slice(0, 6),
        title,
      };
      const nextSchedule = [...store.schedule, newItem].sort(
        (a, b) => a.minutes - b.minutes
      );
      setStore((prev) => ({ ...prev, schedule: nextSchedule }));
      void patchStore({ schedule: nextSchedule });
    },
    [store.schedule, patchStore]
  );

  const handleRemoveScheduleItem = useCallback(
    (id: string) => {
      if (store.schedule.length <= 1) return;
      const nextSchedule = store.schedule.filter((s) => s.id !== id);
      setStore((prev) => ({ ...prev, schedule: nextSchedule }));
      void patchStore({ schedule: nextSchedule });
    },
    [store.schedule, patchStore]
  );

  const handleUpdateSlotAlert = useCallback(
    (slotId: string, alert: AlertLevel) => {
      const updatedScene: SceneConfig = {
        ...activeScene,
        slots: activeScene.slots.map((s) =>
          s.id === slotId ? { ...s, alert } : s
        ),
      };
      handleUpdateScene(updatedScene);
    },
    [activeScene, handleUpdateScene]
  );

  const handlePushSampleToSlot = useCallback(async (slot: TileSlot) => {
    const meta = TILE_REGISTRY[slot.type];
    try {
      if (slot.type === 'event_stream') {
        await fetch(`/api/v1/tiles/${encodeURIComponent(slot.id)}/events`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tag: 'TEST',
            color: 'cyan',
            msg: `manual push test into slot [${slot.id}]`,
          }),
        });
      } else {
        const sample = meta?.samplePayload || {
          endpoint: 'LAN PUSH :3000',
          slotId: slot.id,
          status: 'LIVE',
        };
        await fetch(`/api/v1/tiles/${encodeURIComponent(slot.id)}/data`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sample),
        });
      }
    } catch {
      // Ignore transient error
    }
  }, []);

  const handleTriggerSamplePush = useCallback(async () => {
    await patchStore({ pushSamplePayloads: true });
  }, [patchStore]);

  const handleResetStandby = useCallback(async () => {
    await patchStore({ resetStandby: true });
  }, [patchStore]);

  const handleFactoryReset = useCallback(async () => {
    saveLocalSyncPref('follow', null);
    await patchStore({ reset: true });
  }, [saveLocalSyncPref, patchStore]);

  return (
    <div
      className={`matrix-shell matrix-viewport-root w-screen h-screen overflow-hidden ${
        store.features.theme === 'eink' ? 'app-theme-eink' : 'app-theme-oled'
      }`}
    >
      <MatrixGridLayout
        scene={activeScene}
        features={store.features}
        telemetry={telemetry}
        media={media}
        tasks={store.tasks}
        archivedCompletedCount={store.archivedCompletedCount}
        schedule={store.schedule}
        pomodoro={store.pomodoro}
        quickMemo={store.quickMemo}
        eventLog={store.eventLog}
        onlineScreens={onlineScreens}
        sseStatus={sseStatus}
        authRequired={initialData.authRequired}
        initialServerTime={initialData.serverTime}
        wakeLockActive={wakeLockActive}
        isFullscreen={isFullscreen}
        syncMode={syncMode}
        pulsedSlotId={pulsedSlotId}
        pulsedAt={pulsedAt}
        onExpandSlot={(slotId) => setExpandedSlotId(slotId)}
        onOpenManager={() => {
          setDrawerTab('widgets');
          setDrawerOpen(true);
        }}
        onToggleFullscreen={handleToggleFullscreen}
        onMediaCommand={handleMediaCommand}
        onPomodoroAction={handlePomodoroAction}
        onAddTask={handleAddTask}
        onCycleTaskStatus={handleCycleTaskStatus}
        onArchiveTask={handleArchiveTask}
      />

      <ExpandedTileOverlay
        slot={expandedSlot}
        lanBaseUrl={computedLanBaseUrl}
        features={store.features}
        telemetry={telemetry}
        media={media}
        pendingCommands={pendingCommands}
        tasks={store.tasks}
        schedule={store.schedule}
        pomodoro={store.pomodoro}
        quickMemo={store.quickMemo}
        wakeLockActive={wakeLockActive}
        isFullscreen={isFullscreen}
        onClose={() => setExpandedSlotId(null)}
        onReplaceSlotInManager={(slotId) => {
          setExpandedSlotId(null);
          setDrawerSlotId(slotId);
          setDrawerTab('widgets');
          setDrawerOpen(true);
        }}
        onUpdateSlotAlert={handleUpdateSlotAlert}
        onPushSampleToSlot={handlePushSampleToSlot}
        onMediaCommand={handleMediaCommand}
        onPushMediaPreset={handlePushMediaPreset}
        onPomodoroAction={handlePomodoroAction}
        onAddTask={handleAddTask}
        onCycleTaskStatus={handleCycleTaskStatus}
        onArchiveTask={handleArchiveTask}
        onSaveQuickMemo={handleSaveQuickMemo}
        onAddScheduleItem={handleAddScheduleItem}
        onRemoveScheduleItem={handleRemoveScheduleItem}
        onToggleWakeLock={handleToggleWakeLock}
        onToggleFullscreen={handleToggleFullscreen}
      />

      <ManagerDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        initialSelectedSlotId={drawerSlotId}
        scene={activeScene}
        scenes={store.scenes}
        activeGlobalSceneId={store.activeGlobalSceneId}
        syncMode={syncMode}
        lockedSceneId={lockedSceneId}
        features={store.features}
        sseStatus={sseStatus}
        onlineScreens={onlineScreens}
        hostHints={initialData.hostHints}
        lanBaseUrl={computedLanBaseUrl}
        selectedLanHost={selectedLanHost}
        authRequired={initialData.authRequired}
        wakeLockSupported={wakeLockSupported}
        wakeLockActive={wakeLockActive}
        isFullscreen={isFullscreen}
        onSelectLanHost={setSelectedLanHost}
        onClose={() => setDrawerOpen(false)}
        onUpdateScene={handleUpdateScene}
        onSelectScene={handleSelectScene}
        onSetSyncMode={handleSetSyncMode}
        onCreateCustomScene={handleCreateCustomScene}
        onDeleteCustomScene={handleDeleteCustomScene}
        onUpdateFeatures={handleUpdateFeatures}
        onToggleWakeLock={handleToggleWakeLock}
        onToggleFullscreen={handleToggleFullscreen}
        onTriggerSamplePush={handleTriggerSamplePush}
        onResetStandby={handleResetStandby}
        onFactoryReset={handleFactoryReset}
      />
    </div>
  );
}
