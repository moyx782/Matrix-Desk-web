import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { NextRequest } from 'next/server';
import {
  applyMediaCommand,
  clampNumber,
  computePomodoroRemaining,
  createDefaultStore,
  MOCK_PLAYLIST,
  POMODORO_PRESETS,
  sanitizeCoverUrl,
  sanitizeText,
  TILE_REGISTRY,
  validateAlertLevel,
  validateSlotGeometry,
  validateTelemetryInput,
} from '../matrix-logic';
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
  TaskPriority,
  TaskStatus,
  TelemetryPoint,
  TelemetrySnapshot,
  TelemetryState,
  TileSlot,
  TileType,
} from '../matrix-types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'matrix-store.json');
const MAX_HISTORY = 60;
const MAX_COMMANDS = 40;
const MAX_EVENT_LOG = 32;

interface SseClient {
  id: string;
  send: (chunk: Uint8Array) => void;
  close: () => void;
}

function nowTimeCode(d = new Date()): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function stepMockTelemetry(prev: TelemetrySnapshot, now: number): TelemetrySnapshot {
  const wave = Math.sin(now / 6500) * 6.5;
  const jitter = (Math.random() - 0.48) * 5.2;
  const cpu = Number(Math.min(92, Math.max(16, prev.cpu * 0.78 + (34 + wave) * 0.22 + jitter)).toFixed(1));
  const memDrift = (Math.random() - 0.5) * 1.4;
  const memory = Number(Math.min(89, Math.max(38, prev.memory + memDrift)).toFixed(1));
  const memoryUsedGb = Number(((memory / 100) * prev.memoryTotalGb).toFixed(1));
  const temp = Number(Math.min(84, Math.max(41, 44 + cpu * 0.34 + (Math.random() - 0.5) * 1.8)).toFixed(1));
  const netDownKbps = Math.max(
    180,
    Math.round(prev.netDownKbps * 0.65 + (1800 + Math.abs(Math.sin(now / 4200)) * 4200) * 0.35 + (Math.random() - 0.45) * 620)
  );
  const netUpKbps = Math.max(
    64,
    Math.round(prev.netUpKbps * 0.68 + (420 + Math.abs(Math.cos(now / 5100)) * 960) * 0.32 + (Math.random() - 0.45) * 180)
  );
  const gpu = Number(Math.min(95, Math.max(12, prev.gpu * 0.8 + (24 + Math.abs(wave) * 2.2) * 0.2 + (Math.random() - 0.5) * 4)).toFixed(1));

  return {
    ts: now,
    hostname: prev.hostname,
    cpu,
    memory,
    memoryUsedGb,
    memoryTotalGb: prev.memoryTotalGb,
    temp,
    netDownKbps,
    netUpKbps,
    gpu,
  };
}

function sanitizeSlots(rawSlots: unknown, cols: number, rows: number, fallback: TileSlot[]): TileSlot[] {
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) return fallback;
  const validTypes = Object.keys(TILE_REGISTRY) as TileType[];
  const result: TileSlot[] = [];

  for (const item of rawSlots.slice(0, 48)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type: TileType = validTypes.includes(obj.type as TileType)
      ? (obj.type as TileType)
      : 'kv_card';
    const id = sanitizeText(obj.id, 48, `slot-${result.length + 1}`);
    const meta = TILE_REGISTRY[type];
    const title = sanitizeText(obj.title, 64, `${type.toUpperCase()} // ${meta.name}`);
    const geom = validateSlotGeometry(
      {
        x: obj.x as number,
        y: obj.y as number,
        w: obj.w as number,
        h: obj.h as number,
      },
      cols,
      rows
    );
    const pSpan = obj.pSpan === 3 ? 3 : 6;
    const pMinH = Math.round(clampNumber(obj.pMinH, 96, 520, geom.h >= 4 ? 230 : 144));
    const source = sanitizeText(
      obj.source,
      80,
      meta.needsSource ? `push://${id}` : `local://${type}`
    );
    const alert = validateAlertLevel(obj.alert, 'normal');
    const data =
      obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
        ? (obj.data as Record<string, unknown>)
        : null;

    result.push({
      id,
      type,
      title,
      ...geom,
      pSpan,
      pMinH,
      source,
      alert,
      data,
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : undefined,
    });
  }

  return result.length > 0 ? result : fallback;
}

function sanitizeScenes(raw: unknown, fallback: SceneConfig[]): SceneConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const list: SceneConfig[] = [];

  for (const sc of raw.slice(0, 16)) {
    if (!sc || typeof sc !== 'object') continue;
    const obj = sc as Record<string, unknown>;
    // Reject legacy v1 scenes that used `tiles` instead of `slots`
    if (!Array.isArray(obj.slots)) continue;
    const cols = Math.round(clampNumber(obj.cols, 4, 16, 12));
    const rows = Math.round(clampNumber(obj.rows, 4, 12, 8));
    const id = sanitizeText(obj.id, 48, `scene-${list.length + 1}`);
    const name = sanitizeText(obj.name, 48, `场景 ${list.length + 1}`);
    const description = sanitizeText(obj.description, 120, `${cols}×${rows} 极细线矩阵场景`);
    const slots = sanitizeSlots(obj.slots, cols, rows, fallback[0].slots);

    list.push({
      id,
      name,
      description,
      isPreset: Boolean(obj.isPreset),
      cols,
      rows,
      gapPx: 1,
      slots,
    });
  }

  return list.length > 0 ? list : fallback;
}

function sanitizeFeatures(raw: unknown, fallback: FeatureSettings): FeatureSettings {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  return {
    theme: obj.theme === 'eink' ? 'eink' : 'oled',
    wakelock: typeof obj.wakelock === 'boolean' ? obj.wakelock : fallback.wakelock,
    oledPixelShift:
      typeof obj.oledPixelShift === 'boolean' ? obj.oledPixelShift : fallback.oledPixelShift,
    alertBorderEnabled:
      typeof obj.alertBorderEnabled === 'boolean'
        ? obj.alertBorderEnabled
        : fallback.alertBorderEnabled,
    dataSourceMode: obj.dataSourceMode === 'mock' ? 'mock' : 'standby',
    alertThresholdCpu: Math.round(clampNumber(obj.alertThresholdCpu, 50, 99, fallback.alertThresholdCpu)),
    alertThresholdTemp: Math.round(clampNumber(obj.alertThresholdTemp, 50, 105, fallback.alertThresholdTemp)),
  };
}

function sanitizeTasks(raw: unknown, fallback: MatrixTaskItem[]): MatrixTaskItem[] {
  if (!Array.isArray(raw)) return fallback;
  const validStatuses: TaskStatus[] = ['todo', 'progress', 'blocked'];
  const validPrios: TaskPriority[] = ['urgent', 'high', 'normal'];
  const items: MatrixTaskItem[] = [];

  for (const it of raw.slice(0, 80)) {
    if (!it || typeof it !== 'object') continue;
    const obj = it as Record<string, unknown>;
    const title = sanitizeText(obj.title, 140, '');
    if (!title) continue;
    const status: TaskStatus = validStatuses.includes(obj.status as TaskStatus)
      ? (obj.status as TaskStatus)
      : 'todo';
    const priority: TaskPriority = validPrios.includes(obj.priority as TaskPriority)
      ? (obj.priority as TaskPriority)
      : 'normal';
    items.push({
      id: sanitizeText(obj.id, 24, `LIN-${200 + items.length}`),
      title,
      status,
      priority,
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
    });
  }
  return items;
}

function sanitizeSchedule(raw: unknown, fallback: ScheduleItem[]): ScheduleItem[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const items: ScheduleItem[] = [];
  for (const it of raw.slice(0, 24)) {
    if (!it || typeof it !== 'object') continue;
    const obj = it as Record<string, unknown>;
    const time = sanitizeText(obj.time, 8, '09:00');
    const [hhStr, mmStr] = time.split(':');
    const hh = clampNumber(hhStr, 0, 23, 9);
    const mm = clampNumber(mmStr, 0, 59, 0);
    const title = sanitizeText(obj.title, 80, '');
    if (!title) continue;
    items.push({
      id: sanitizeText(obj.id, 32, `sch-${items.length + 1}`),
      time: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
      minutes: hh * 60 + mm,
      code: sanitizeText(obj.code, 6, 'SYNC').toUpperCase(),
      title,
    });
  }
  return items.length > 0 ? items.sort((a, b) => a.minutes - b.minutes) : fallback;
}

export class MatrixHub {
  private store: MatrixPersistedStore;
  private telemetry: TelemetryState;
  private media: MediaTrackState;
  private pendingCommands: MediaControlCommand[] = [];
  private clients = new Map<string, SseClient>();
  private encoder = new TextEncoder();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private ciStepTick = 0;

  constructor() {
    this.store = this.loadStoreFromDisk();

    const now = Date.now();
    const seedPoints: TelemetryPoint[] = [];
    let snap: TelemetrySnapshot = {
      ts: now - 35 * 1500,
      hostname: os.hostname() || 'HOST-01',
      cpu: 34.2,
      memory: 54.6,
      memoryUsedGb: 17.5,
      memoryTotalGb: 32,
      temp: 50.8,
      netDownKbps: 1820,
      netUpKbps: 410,
      gpu: 22.0,
    };
    for (let i = 35; i >= 0; i--) {
      snap = stepMockTelemetry(snap, now - i * 1500);
      seedPoints.push({
        ts: snap.ts,
        cpu: snap.cpu,
        memory: snap.memory,
        temp: snap.temp,
        netDownKbps: snap.netDownKbps,
        netUpKbps: snap.netUpKbps,
        gpu: snap.gpu,
      });
    }

    this.telemetry = {
      current: snap,
      history: seedPoints,
      lastPushedAt: null,
    };

    const firstTrack = MOCK_PLAYLIST[0];
    this.media = {
      title: firstTrack.title,
      artist: firstTrack.artist,
      album: firstTrack.album,
      coverUrl: firstTrack.coverUrl,
      durationSec: firstTrack.durationSec,
      positionSec: 64,
      isPlaying: true,
      volume: 74,
      sourcePlatform: 'LAN-SYNC',
      updatedAt: now,
      lastPushedAt: null,
    };

    this.startLoop();
  }

  private loadStoreFromDisk(): MatrixPersistedStore {
    const fallback = createDefaultStore();
    try {
      if (!fs.existsSync(STORE_FILE)) {
        this.writeStoreSync(fallback);
        return fallback;
      }
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      // Upgrade older v1 store seamlessly to v2 12x8 hairline matrix schema
      if (parsed.version !== 2) {
        this.writeStoreSync(fallback);
        return fallback;
      }

      const scenes = sanitizeScenes(parsed.scenes, fallback.scenes);
      const reqActive = sanitizeText(parsed.activeGlobalSceneId, 48, fallback.activeGlobalSceneId);
      const activeGlobalSceneId = scenes.some((s) => s.id === reqActive)
        ? reqActive
        : scenes[0].id;

      const features = sanitizeFeatures(parsed.features, fallback.features);
      const tasks = sanitizeTasks(parsed.tasks, fallback.tasks);
      const schedule = sanitizeSchedule(parsed.schedule, fallback.schedule);

      const rawPomo = (parsed.pomodoro || {}) as Record<string, unknown>;
      const validModes: PomodoroMode[] = ['focus', 'short_break', 'long_break'];
      const pMode: PomodoroMode = validModes.includes(rawPomo.mode as PomodoroMode)
        ? (rawPomo.mode as PomodoroMode)
        : 'focus';
      const durationSec = Math.round(
        clampNumber(rawPomo.durationSec, 60, 7200, POMODORO_PRESETS[pMode].minutes * 60)
      );
      const remainingSec = Math.round(
        clampNumber(rawPomo.remainingSec, 0, durationSec, durationSec)
      );
      const isRunning = Boolean(rawPomo.isRunning) && typeof rawPomo.targetEndTime === 'number';
      const targetEndTime = isRunning ? Number(rawPomo.targetEndTime) : null;

      return {
        version: 2,
        activeGlobalSceneId,
        scenes,
        features,
        tasks,
        archivedCompletedCount: Math.round(
          clampNumber(parsed.archivedCompletedCount, 0, 99999, fallback.archivedCompletedCount)
        ),
        nextIssueNum: Math.round(
          clampNumber(parsed.nextIssueNum, 100, 999999, fallback.nextIssueNum)
        ),
        schedule,
        pomodoro: {
          mode: pMode,
          durationSec,
          remainingSec,
          isRunning,
          targetEndTime,
          completedSessions: Math.round(clampNumber(rawPomo.completedSessions, 0, 99999, 3)),
          focusedTaskId: sanitizeText(rawPomo.focusedTaskId, 24, tasks[0]?.id || 'LIN-204'),
        },
        quickMemo:
          typeof parsed.quickMemo === 'string'
            ? parsed.quickMemo.slice(0, 2000)
            : fallback.quickMemo,
        eventLog: Array.isArray(parsed.eventLog)
          ? (parsed.eventLog as BusEventItem[]).slice(-MAX_EVENT_LOG)
          : fallback.eventLog,
      };
    } catch {
      return fallback;
    }
  }

  private writeStoreSync(data: MatrixPersistedStore): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpPath = `${STORE_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmpPath, STORE_FILE);
    } catch {
      // Memory state remains authoritative if filesystem is read-only
    }
  }

  private appendEventInternal(tag: string, color: BusEventItem['color'], msg: string): void {
    const item: BusEventItem = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: nowTimeCode(),
      tag: tag.slice(0, 4).padEnd(4, ' '),
      color: color || 'cyan',
      msg: msg.slice(0, 140),
    };
    this.store = {
      ...this.store,
      eventLog: [...this.store.eventLog, item].slice(-MAX_EVENT_LOG),
    };
    this.broadcast('event_bus', item);
  }

  private startLoop(): void {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => {
      const now = Date.now();
      this.ciStepTick = (this.ciStepTick + 1) % 8;

      // 1. Server-authoritative Pomodoro countdown completion
      if (this.store.pomodoro.isRunning && this.store.pomodoro.targetEndTime) {
        const status = computePomodoroRemaining(this.store.pomodoro, now);
        if (status.completed) {
          const wasFocus = this.store.pomodoro.mode === 'focus';
          const nextMode: PomodoroMode = wasFocus ? 'short_break' : 'focus';
          const nextDur = POMODORO_PRESETS[nextMode].minutes * 60;
          this.store = {
            ...this.store,
            pomodoro: {
              ...this.store.pomodoro,
              mode: nextMode,
              durationSec: nextDur,
              remainingSec: nextDur,
              isRunning: false,
              targetEndTime: null,
              completedSessions: wasFocus
                ? this.store.pomodoro.completedSessions + 1
                : this.store.pomodoro.completedSessions,
            },
          };
          this.appendEventInternal(
            'POMO',
            'emerald',
            wasFocus ? 'focus session completed → short break ready' : 'break finished → focus ready'
          );
          this.writeStoreSync(this.store);
          this.broadcast('scenes_updated', {
            store: this.store,
            onlineScreens: this.getOnlineScreensCount(),
          });
        }
      }

      // 2. Smart Mock Fallback when no external push has occurred in last 10s
      const externalTelemetryActive =
        this.telemetry.lastPushedAt !== null && now - this.telemetry.lastPushedAt < 10_000;
      if (!externalTelemetryActive) {
        const nextSnap = stepMockTelemetry(this.telemetry.current, now);
        const pt: TelemetryPoint = {
          ts: nextSnap.ts,
          cpu: nextSnap.cpu,
          memory: nextSnap.memory,
          temp: nextSnap.temp,
          netDownKbps: nextSnap.netDownKbps,
          netUpKbps: nextSnap.netUpKbps,
          gpu: nextSnap.gpu,
        };
        this.telemetry = {
          ...this.telemetry,
          current: nextSnap,
          history: [...this.telemetry.history, pt].slice(-MAX_HISTORY),
        };
        this.broadcast('telemetry', this.telemetry);
      }

      const externalMediaActive =
        this.media.lastPushedAt !== null && now - this.media.lastPushedAt < 10_000;
      if (!externalMediaActive && this.media.isPlaying) {
        const nextPos = this.media.positionSec + 1.5;
        if (nextPos >= this.media.durationSec) {
          this.media = applyMediaCommand(this.media, 'next');
        } else {
          this.media = {
            ...this.media,
            positionSec: Number(nextPos.toFixed(1)),
            updatedAt: now,
          };
        }
        this.broadcast('media', {
          media: this.media,
          pendingCommands: this.pendingCommands,
        });
      }
    }, 1500);
  }

  public isAuthRequired(): boolean {
    const token = process.env.MATRIX_PUSH_TOKEN?.trim();
    return Boolean(token && token !== 'MY_MATRIX_PUSH_TOKEN');
  }

  public verifyPushAuth(req: NextRequest): boolean {
    const configuredToken = process.env.MATRIX_PUSH_TOKEN?.trim();
    if (!configuredToken || configuredToken === 'MY_MATRIX_PUSH_TOKEN') {
      return true;
    }
    const authHeader = req.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return false;
    const provided = authHeader.slice('Bearer '.length).trim();
    const a = Buffer.from(configuredToken, 'utf-8');
    const b = Buffer.from(provided, 'utf-8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  public getHostLanIps(): string[] {
    const ips = new Set<string>();
    try {
      const nets = os.networkInterfaces();
      for (const name of Object.keys(nets)) {
        for (const net of nets[name] || []) {
          if (
            net.family === 'IPv4' &&
            !net.internal &&
            !net.address.startsWith('169.254.')
          ) {
            ips.add(net.address);
          }
        }
      }
    } catch {
      // Ignore interface lookup errors
    }
    if (ips.size === 0) {
      ips.add('192.168.1.100');
    }
    return Array.from(ips);
  }

  public getOnlineScreensCount(): number {
    return Math.max(1, this.clients.size);
  }

  public getInitialPayload(): InitialSyncPayload {
    const now = Date.now();
    const pomoSnapshot = this.store.pomodoro.isRunning
      ? {
          ...this.store.pomodoro,
          remainingSec: computePomodoroRemaining(this.store.pomodoro, now).remainingSec,
        }
      : this.store.pomodoro;

    return {
      store: {
        ...this.store,
        pomodoro: pomoSnapshot,
      },
      telemetry: this.telemetry,
      media: this.media,
      pendingCommands: this.pendingCommands,
      onlineScreens: this.getOnlineScreensCount(),
      hostHints: this.getHostLanIps(),
      authRequired: this.isAuthRequired(),
      serverTime: now,
    };
  }

  public getStore(): MatrixPersistedStore {
    return this.store;
  }

  public updateStore(patch: Record<string, unknown>): MatrixPersistedStore {
    const now = Date.now();

    // Full factory reset
    if (patch.reset === true) {
      const fresh = createDefaultStore();
      this.store = fresh;
      this.writeStoreSync(fresh);
      this.broadcast('scenes_updated', {
        store: this.store,
        onlineScreens: this.getOnlineScreensCount(),
      });
      return this.store;
    }

    // Reset external slot payloads to honest zero-data STANDBY
    if (patch.resetStandby === true) {
      const cleanedScenes = this.store.scenes.map((sc) => ({
        ...sc,
        slots: sc.slots.map((slot) => ({
          ...slot,
          alert: 'normal' as AlertLevel,
          data:
            slot.type === 'pomodoro_todo' && slot.data?.subMode
              ? { subMode: slot.data.subMode }
              : null,
        })),
      }));
      this.store = {
        ...this.store,
        scenes: cleanedScenes,
        features: {
          ...this.store.features,
          dataSourceMode: 'standby',
        },
      };
      this.appendEventInternal('STBY', 'amber', 'restored slots to zero-fake-data STANDBY');
      this.writeStoreSync(this.store);
      this.broadcast('scenes_updated', {
        store: this.store,
        onlineScreens: this.getOnlineScreensCount(),
      });
      return this.store;
    }

    // Push sample real JSON payloads into external slots (for 1-click LAN test bar)
    if (patch.pushSamplePayloads === true) {
      const ts = nowTimeCode();
      const updatedScenes = this.store.scenes.map((sc) => ({
        ...sc,
        slots: sc.slots.map((slot) => {
          const meta = TILE_REGISTRY[slot.type];
          if (!meta?.needsSource || !meta.samplePayload) return slot;
          if (slot.type === 'event_stream') {
            return {
              ...slot,
              updatedAt: now,
              data: {
                events: [
                  { ts, tag: 'PUSH', color: 'cyan', msg: `POST /api/v1/tiles/${slot.id}/data (200 OK)` },
                  { ts, tag: 'AGT ', color: 'amber', msg: 'agent-04 invoked tool: verify_matrix_grid' },
                  { ts, tag: 'SYNC', color: 'emerald', msg: `broadcasted to ${this.getOnlineScreensCount()} LAN screen(s)` },
                ],
              },
            };
          }
          return {
            ...slot,
            updatedAt: now,
            data: { ...meta.samplePayload },
          };
        }),
      }));

      this.store = {
        ...this.store,
        scenes: updatedScenes,
      };
      this.appendEventInternal('PUSH', 'cyan', 'received external LAN JSON payloads across active slots');
      this.writeStoreSync(this.store);
      this.broadcast('scenes_updated', {
        store: this.store,
        onlineScreens: this.getOnlineScreensCount(),
        pulsedAt: now,
      });
      return this.store;
    }

    const nextScenes =
      patch.scenes !== undefined
        ? sanitizeScenes(patch.scenes, this.store.scenes)
        : this.store.scenes;

    const requestedActiveId =
      typeof patch.activeGlobalSceneId === 'string'
        ? sanitizeText(patch.activeGlobalSceneId, 48, this.store.activeGlobalSceneId)
        : this.store.activeGlobalSceneId;
    const activeGlobalSceneId = nextScenes.some((s) => s.id === requestedActiveId)
      ? requestedActiveId
      : nextScenes[0].id;

    if (activeGlobalSceneId !== this.store.activeGlobalSceneId) {
      const scObj = nextScenes.find((s) => s.id === activeGlobalSceneId);
      this.appendEventInternal('SCEN', 'cyan', `global scene → ${scObj?.name || activeGlobalSceneId}`);
    }

    const nextFeatures =
      patch.features !== undefined
        ? sanitizeFeatures(patch.features, this.store.features)
        : this.store.features;

    const nextTasks =
      patch.tasks !== undefined
        ? sanitizeTasks(patch.tasks, this.store.tasks)
        : this.store.tasks;

    const nextArchived =
      typeof patch.archivedCompletedCount === 'number'
        ? Math.round(clampNumber(patch.archivedCompletedCount, 0, 99999, this.store.archivedCompletedCount))
        : this.store.archivedCompletedCount;

    const nextIssueNum =
      typeof patch.nextIssueNum === 'number'
        ? Math.round(clampNumber(patch.nextIssueNum, 100, 999999, this.store.nextIssueNum))
        : this.store.nextIssueNum;

    const nextSchedule =
      patch.schedule !== undefined
        ? sanitizeSchedule(patch.schedule, this.store.schedule)
        : this.store.schedule;

    const nextMemo =
      typeof patch.quickMemo === 'string'
        ? patch.quickMemo.slice(0, 2000)
        : this.store.quickMemo;

    let nextPomodoro = this.store.pomodoro;
    if (patch.pomodoroAction && typeof patch.pomodoroAction === 'object') {
      const act = patch.pomodoroAction as Record<string, unknown>;
      const type = act.type as string;
      if (type === 'start') {
        const curRem =
          nextPomodoro.remainingSec > 0 ? nextPomodoro.remainingSec : nextPomodoro.durationSec;
        nextPomodoro = {
          ...nextPomodoro,
          isRunning: true,
          remainingSec: curRem,
          targetEndTime: now + curRem * 1000,
        };
        this.appendEventInternal('FOC ', 'cyan', `focus timer started (${Math.round(curRem / 60)}m)`);
      } else if (type === 'pause') {
        const status = computePomodoroRemaining(nextPomodoro, now);
        nextPomodoro = {
          ...nextPomodoro,
          isRunning: false,
          remainingSec: status.remainingSec,
          targetEndTime: null,
        };
        this.appendEventInternal('FOC ', 'amber', 'focus timer paused');
      } else if (type === 'toggle') {
        if (nextPomodoro.isRunning) {
          const status = computePomodoroRemaining(nextPomodoro, now);
          nextPomodoro = {
            ...nextPomodoro,
            isRunning: false,
            remainingSec: status.remainingSec,
            targetEndTime: null,
          };
        } else {
          const curRem =
            nextPomodoro.remainingSec > 0 ? nextPomodoro.remainingSec : nextPomodoro.durationSec;
          nextPomodoro = {
            ...nextPomodoro,
            isRunning: true,
            remainingSec: curRem,
            targetEndTime: now + curRem * 1000,
          };
        }
      } else if (type === 'reset') {
        nextPomodoro = {
          ...nextPomodoro,
          isRunning: false,
          remainingSec: nextPomodoro.durationSec,
          targetEndTime: null,
        };
      } else if (type === 'set_mode') {
        const validModes: PomodoroMode[] = ['focus', 'short_break', 'long_break'];
        const mode: PomodoroMode = validModes.includes(act.mode as PomodoroMode)
          ? (act.mode as PomodoroMode)
          : 'focus';
        const mins =
          typeof act.minutes === 'number'
            ? clampNumber(act.minutes, 1, 120, POMODORO_PRESETS[mode].minutes)
            : POMODORO_PRESETS[mode].minutes;
        const dur = Math.round(mins * 60);
        nextPomodoro = {
          ...nextPomodoro,
          mode,
          durationSec: dur,
          remainingSec: dur,
          isRunning: false,
          targetEndTime: null,
        };
      } else if (type === 'focus_task' && typeof act.taskId === 'string') {
        nextPomodoro = {
          ...nextPomodoro,
          focusedTaskId: sanitizeText(act.taskId, 24, nextPomodoro.focusedTaskId),
        };
        this.appendEventInternal('FOC ', 'cyan', `active focus bound → ${nextPomodoro.focusedTaskId}`);
      }
    }

    if (patch.busEvent && typeof patch.busEvent === 'object') {
      const bev = patch.busEvent as Record<string, unknown>;
      const tag = sanitizeText(bev.tag, 4, 'INFO');
      const msg = sanitizeText(bev.msg, 120, '');
      const color = (bev.color as BusEventItem['color']) || 'cyan';
      if (msg) {
        this.appendEventInternal(tag, color, msg);
      }
    }

    this.store = {
      ...this.store,
      activeGlobalSceneId,
      scenes: nextScenes,
      features: nextFeatures,
      tasks: nextTasks,
      archivedCompletedCount: nextArchived,
      nextIssueNum,
      schedule: nextSchedule,
      pomodoro: nextPomodoro,
      quickMemo: nextMemo,
    };

    this.writeStoreSync(this.store);
    this.broadcast('scenes_updated', {
      store: this.store,
      onlineScreens: this.getOnlineScreensCount(),
    });
    return this.store;
  }

  public updateTileData(
    tileId: string,
    body: Record<string, unknown>
  ): { found: boolean; slot: TileSlot | null } {
    const now = Date.now();
    const mode = body.mode === 'merge' ? 'merge' : 'replace';
    const nextAlert = body.alert !== undefined ? validateAlertLevel(body.alert) : undefined;

    // Allow either `{ data: {...}, alert, mode }` or direct flat payload `{ title, progress, ... }`
    const rawPayload =
      body.data && typeof body.data === 'object' && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : Object.fromEntries(
            Object.entries(body).filter(([k]) => k !== 'mode' && k !== 'alert')
          );

    let matchedSlot: TileSlot | null = null;
    const nextScenes = this.store.scenes.map((sc) => ({
      ...sc,
      slots: sc.slots.map((slot) => {
        if (slot.id !== tileId) return slot;
        const mergedData =
          mode === 'merge' && slot.data
            ? { ...slot.data, ...rawPayload }
            : rawPayload;
        const updated: TileSlot = {
          ...slot,
          alert: nextAlert ?? slot.alert,
          data: mergedData,
          updatedAt: now,
        };
        matchedSlot = updated;
        return updated;
      }),
    }));

    if (!matchedSlot) {
      return { found: false, slot: null };
    }

    this.store = {
      ...this.store,
      scenes: nextScenes,
    };
    this.appendEventInternal('TILE', 'cyan', `slot ${tileId} updated via HTTP push`);
    this.writeStoreSync(this.store);
    this.broadcast('scenes_updated', {
      store: this.store,
      onlineScreens: this.getOnlineScreensCount(),
      pulsedSlotId: tileId,
      pulsedAt: now,
    });
    return { found: true, slot: matchedSlot };
  }

  public appendTileEvents(
    tileId: string,
    body: Record<string, unknown> | unknown[]
  ): { count: number } {
    const now = Date.now();
    const rawList = Array.isArray(body)
      ? body
      : Array.isArray((body as Record<string, unknown>).events)
        ? ((body as Record<string, unknown>).events as unknown[])
        : [body];

    const incoming: BusEventItem[] = [];
    for (const item of rawList.slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const msg = sanitizeText(obj.msg || obj.message || obj.title, 140, '');
      if (!msg) continue;
      const tag = sanitizeText(obj.tag, 4, 'EXT ').toUpperCase();
      const color: BusEventItem['color'] =
        obj.color === 'emerald' || obj.color === 'amber' || obj.color === 'red' || obj.color === 'muted'
          ? obj.color
          : 'cyan';
      const ev: BusEventItem = {
        id: `ev-${now}-${Math.random().toString(36).slice(2, 6)}`,
        ts: sanitizeText(obj.ts, 12, nowTimeCode()),
        tag,
        color,
        msg,
      };
      incoming.push(ev);
    }

    if (incoming.length === 0) return { count: 0 };

    const nextScenes = this.store.scenes.map((sc) => ({
      ...sc,
      slots: sc.slots.map((slot) => {
        if (slot.id !== tileId && slot.type !== 'event_stream') return slot;
        if (slot.id !== tileId) return slot;
        const prevEvents = Array.isArray(slot.data?.events)
          ? (slot.data.events as BusEventItem[])
          : [];
        return {
          ...slot,
          updatedAt: now,
          data: {
            ...(slot.data || {}),
            events: [...prevEvents, ...incoming].slice(-24),
          },
        };
      }),
    }));

    this.store = {
      ...this.store,
      scenes: nextScenes,
      eventLog: [...this.store.eventLog, ...incoming].slice(-MAX_EVENT_LOG),
    };
    this.writeStoreSync(this.store);
    this.broadcast('scenes_updated', {
      store: this.store,
      onlineScreens: this.getOnlineScreensCount(),
      pulsedSlotId: tileId,
      pulsedAt: now,
    });
    return { count: incoming.length };
  }

  public pushTelemetry(body: Record<string, unknown>): TelemetryState {
    const now = Date.now();
    const snap = validateTelemetryInput(body, this.telemetry.current);
    const pt: TelemetryPoint = {
      ts: now,
      cpu: snap.cpu,
      memory: snap.memory,
      temp: snap.temp,
      netDownKbps: snap.netDownKbps,
      netUpKbps: snap.netUpKbps,
      gpu: snap.gpu,
    };
    this.telemetry = {
      current: { ...snap, ts: now },
      history: [...this.telemetry.history, pt].slice(-MAX_HISTORY),
      lastPushedAt: now,
    };
    this.appendEventInternal('TEL ', 'emerald', `telemetry push from ${snap.hostname} (CPU ${snap.cpu}%)`);
    this.broadcast('telemetry', this.telemetry);
    return this.telemetry;
  }

  public pushMedia(body: Record<string, unknown>): {
    media: MediaTrackState;
    pendingCommands: MediaControlCommand[];
  } {
    const now = Date.now();
    const durationSec = Math.round(clampNumber(body.durationSec, 1, 36_000, this.media.durationSec));
    const positionSec = Number(clampNumber(body.positionSec, 0, durationSec, this.media.positionSec).toFixed(1));
    this.media = {
      title: sanitizeText(body.title, 120, this.media.title),
      artist: sanitizeText(body.artist, 100, this.media.artist),
      album: sanitizeText(body.album, 100, this.media.album),
      coverUrl:
        body.coverBase64 && typeof body.coverBase64 === 'string'
          ? sanitizeCoverUrl(body.coverBase64, this.media.coverUrl)
          : sanitizeCoverUrl(body.coverUrl, this.media.coverUrl),
      durationSec,
      positionSec,
      isPlaying: typeof body.isPlaying === 'boolean' ? body.isPlaying : this.media.isPlaying,
      volume: Math.round(clampNumber(body.volume, 0, 100, this.media.volume)),
      sourcePlatform: sanitizeText(body.sourcePlatform || body.platform, 24, 'LAN-BRIDGE'),
      updatedAt: now,
      lastPushedAt: now,
    };

    const commandsToReturn = [...this.pendingCommands];
    if (body.ackCommands === true) {
      this.pendingCommands = [];
    }
    this.appendEventInternal('MED ', 'cyan', `now playing → ${this.media.title}`);
    this.broadcast('media', {
      media: this.media,
      pendingCommands: this.pendingCommands,
    });
    return {
      media: this.media,
      pendingCommands: commandsToReturn,
    };
  }

  public dispatchMediaCommand(body: Record<string, unknown>): {
    command: MediaControlCommand;
    media: MediaTrackState;
    pendingCommands: MediaControlCommand[];
  } {
    const rawAct = String(body.action || 'toggle');
    const aliasMap: Record<string, MediaControlAction> = {
      play: 'play',
      pause: 'pause',
      toggle: 'toggle',
      play_pause: 'toggle',
      next: 'next',
      prev: 'prev',
      previous: 'prev',
      volume: 'volume',
      seek: 'seek',
    };
    const action: MediaControlAction = aliasMap[rawAct] || 'toggle';
    const value =
      typeof body.value === 'number' && Number.isFinite(body.value) ? body.value : undefined;
    const now = Date.now();
    const command: MediaControlCommand = {
      id: `cmd-${now}-${Math.random().toString(36).slice(2, 7)}`,
      action,
      value,
      sourceDevice: sanitizeText(body.sourceDevice, 48, 'Matrix-Desk Secondary Screen'),
      createdAt: now,
    };

    this.pendingCommands = [...this.pendingCommands, command].slice(-MAX_COMMANDS);
    this.media = applyMediaCommand(this.media, action, value);
    this.appendEventInternal('CTRL', 'cyan', `media cmd [${action.toUpperCase()}] queued`);

    this.broadcast('media', {
      media: this.media,
      pendingCommands: this.pendingCommands,
    });

    return {
      command,
      media: this.media,
      pendingCommands: this.pendingCommands,
    };
  }

  public pullPendingCommands(ack = true): MediaControlCommand[] {
    const items = [...this.pendingCommands];
    if (ack && this.pendingCommands.length > 0) {
      this.pendingCommands = [];
      this.broadcast('media', {
        media: this.media,
        pendingCommands: this.pendingCommands,
      });
    }
    return items;
  }

  public getMediaState(): MediaTrackState {
    return this.media;
  }

  public addClient(client: SseClient): void {
    this.clients.set(client.id, client);
    this.broadcast('presence', {
      onlineScreens: this.getOnlineScreensCount(),
    });
  }

  public removeClient(id: string): void {
    if (this.clients.delete(id)) {
      this.broadcast('presence', {
        onlineScreens: this.getOnlineScreensCount(),
      });
    }
  }

  public formatSseEvent(event: string, data: unknown): Uint8Array {
    return this.encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  public broadcast(event: string, data: unknown): void {
    if (this.clients.size === 0) return;
    const payload = this.formatSseEvent(event, data);
    for (const [id, client] of this.clients.entries()) {
      try {
        client.send(payload);
      } catch {
        this.clients.delete(id);
      }
    }
  }
}

declare global {
  var __matrixHubV2Instance: MatrixHub | undefined;
}

export function getMatrixHub(): MatrixHub {
  if (!globalThis.__matrixHubV2Instance) {
    globalThis.__matrixHubV2Instance = new MatrixHub();
  }
  return globalThis.__matrixHubV2Instance;
}
