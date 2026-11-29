export type TileType =
  | 'clock'
  | 'device_info'
  | 'guide'
  | 'focus'
  | 'metric'
  | 'status_grid'
  | 'sparkline'
  | 'event_stream'
  | 'semantic_list'
  | 'kv_card'
  | 'now_playing'
  | 'telemetry'
  | 'pomodoro_todo'
  | 'schedule';

export type AlertLevel = 'normal' | 'warning' | 'critical';
export type ThemeMode = 'oled' | 'eink';
export type DataSourceMode = 'standby' | 'mock';
export type SyncMode = 'follow' | 'locked';

export interface TilePluginMeta {
  type: TileType;
  name: string;
  category: '本机真实源' | '内置指南' | '通用展示' | '数据展示' | '局域网协同' | '通用兜底';
  needsSource: boolean;
  expandLabel: string;
  desc: string;
  standbyHint: string;
  samplePayload?: Record<string, unknown>;
}

export interface FocusSlotData {
  code?: string;
  title: string;
  subtitle?: string;
  tag?: string;
  rightMetric?: string;
  rightLabel?: string;
  progress?: number;
}

export interface MetricSlotData {
  value: string | number;
  total: string | number;
  percent: number;
  meta1?: string;
  meta2?: string;
}

export interface StatusNodeItem {
  name: string;
  metric: string;
  label: string;
  state: 'ok' | 'warn' | 'crit';
}

export interface StatusGridSlotData {
  nodes: StatusNodeItem[];
}

export interface SparklineSlotData {
  current: string;
  delta?: string;
  sub?: string;
  series: number[];
}

export interface BusEventItem {
  id?: string;
  ts: string;
  tag: string;
  color?: 'cyan' | 'emerald' | 'amber' | 'red' | 'muted';
  msg: string;
}

export interface EventStreamSlotData {
  events: BusEventItem[];
}

export interface SemanticListItem {
  code: string;
  title: string;
  badge: string;
  level: 'normal' | 'active' | 'warn' | 'crit';
}

export interface SemanticListSlotData {
  items: SemanticListItem[];
}

export interface TileSlot {
  id: string;
  type: TileType;
  title: string;
  x: number; // 1-indexed column start
  y: number; // 1-indexed row start
  w: number; // column span
  h: number; // row span
  pSpan?: 3 | 6; // portrait 6-col reflow span
  pMinH?: number; // portrait min-height px
  source: string;
  alert: AlertLevel;
  data: Record<string, unknown> | null;
  updatedAt?: number;
}

export interface SceneConfig {
  id: string;
  name: string;
  description: string;
  isPreset?: boolean;
  cols: number;
  rows: number;
  gapPx: 1;
  slots: TileSlot[];
}

export type TaskStatus = 'todo' | 'progress' | 'blocked';
export type TaskPriority = 'urgent' | 'high' | 'normal';

export interface MatrixTaskItem {
  id: string; // e.g., LIN-204
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  createdAt: number;
}

export interface ScheduleItem {
  id: string;
  time: string; // HH:MM
  minutes: number;
  code: string;
  title: string;
}

export type PomodoroMode = 'focus' | 'short_break' | 'long_break';

export interface PomodoroState {
  mode: PomodoroMode;
  durationSec: number;
  remainingSec: number;
  isRunning: boolean;
  targetEndTime: number | null;
  completedSessions: number;
  focusedTaskId: string;
}

export interface TelemetryPoint {
  ts: number;
  cpu: number;
  memory: number;
  temp: number;
  netDownKbps: number;
  netUpKbps: number;
  gpu: number;
}

export interface TelemetrySnapshot extends TelemetryPoint {
  hostname: string;
  memoryUsedGb: number;
  memoryTotalGb: number;
}

export interface TelemetryState {
  current: TelemetrySnapshot;
  history: TelemetryPoint[];
  lastPushedAt: number | null;
}

export type MediaControlAction =
  | 'play'
  | 'pause'
  | 'toggle'
  | 'next'
  | 'prev'
  | 'volume'
  | 'seek';

export interface MediaTrackState {
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  durationSec: number;
  positionSec: number;
  isPlaying: boolean;
  volume: number;
  sourcePlatform: string;
  updatedAt: number;
  lastPushedAt: number | null;
}

export interface MediaControlCommand {
  id: string;
  action: MediaControlAction;
  value?: number;
  sourceDevice: string;
  createdAt: number;
}

export interface FeatureSettings {
  theme: ThemeMode;
  wakelock: boolean;
  oledPixelShift: boolean;
  alertBorderEnabled: boolean;
  dataSourceMode: DataSourceMode;
  alertThresholdCpu: number;
  alertThresholdTemp: number;
}

export interface MatrixPersistedStore {
  version: number;
  activeGlobalSceneId: string;
  scenes: SceneConfig[];
  features: FeatureSettings;
  tasks: MatrixTaskItem[];
  archivedCompletedCount: number;
  nextIssueNum: number;
  schedule: ScheduleItem[];
  pomodoro: PomodoroState;
  quickMemo: string;
  eventLog: BusEventItem[];
}

export interface InitialSyncPayload {
  store: MatrixPersistedStore;
  telemetry: TelemetryState;
  media: MediaTrackState;
  pendingCommands: MediaControlCommand[];
  onlineScreens: number;
  hostHints: string[];
  authRequired: boolean;
  serverTime: number;
}
