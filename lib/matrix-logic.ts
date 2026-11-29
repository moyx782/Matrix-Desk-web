import type {
  AlertLevel,
  MatrixPersistedStore,
  MatrixTaskItem,
  MediaControlAction,
  MediaTrackState,
  PomodoroMode,
  PomodoroState,
  SceneConfig,
  ScheduleItem,
  SyncMode,
  TelemetrySnapshot,
  TilePluginMeta,
  TileSlot,
  TileType,
} from './matrix-types';

export const POMODORO_PRESETS: Record<
  PomodoroMode,
  { label: string; minutes: number }
> = {
  focus: { label: '专注工作', minutes: 25 },
  short_break: { label: '短休息', minutes: 5 },
  long_break: { label: '长休息', minutes: 15 },
};

export interface MockTrackTemplate {
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  durationSec: number;
}

export const MOCK_PLAYLIST: MockTrackTemplate[] = [
  {
    title: 'Suborbital Horizon',
    artist: 'Klangwerk Telemetry',
    album: 'Nocturne Console Sessions',
    coverUrl: '/covers/cover-1.svg',
    durationSec: 236,
  },
  {
    title: 'Amber Grid Resonance',
    artist: 'Monolith Analog',
    album: 'modular_04',
    coverUrl: '/covers/cover-2.svg',
    durationSec: 214,
  },
  {
    title: 'Zero-Latency Drift',
    artist: ' Kanagawa Tape Lab',
    album: 'Studio Monitor Vol. II',
    coverUrl: '/covers/cover-3.svg',
    durationSec: 198,
  },
  {
    title: 'Silicon Rain',
    artist: 'Vector Field',
    album: '24-Bit Desk Reference',
    coverUrl: '/covers/cover-4.svg',
    durationSec: 252,
  },
];

export const TILE_REGISTRY: Record<TileType, TilePluginMeta> = {
  clock: {
    type: 'clock',
    name: '实时时钟与锚点',
    category: '本机真实源',
    needsSource: false,
    expandLabel: '大屏时钟 + 局域网扫码端点',
    desc: '读取设备真实系统时钟、日期/周数、在线副屏数量及局域网推送服务监听状态；双击切换全屏。',
    standbyHint: '本机实时时钟源',
  },
  device_info: {
    type: 'device_info',
    name: '当前设备信息',
    category: '本机真实源',
    needsSource: false,
    expandLabel: '完整硬件与网络诊断',
    desc: '实时读取分辨率、DPR、在线状态、平台、常亮防休眠开关及宿主机遥测指标。',
    standbyHint: '本机实时硬件源',
  },
  guide: {
    type: 'guide',
    name: '操作指南',
    category: '内置指南',
    needsSource: false,
    expandLabel: '完整接口契约与扫码接入速查',
    desc: '手势说明、Widget 槽位替换指引、局域网扫码直连与 HTTP 推送接口示例；熟悉后可随时替换为业务块。',
    standbyHint: '内置交互指南',
  },
  focus: {
    type: 'focus',
    name: '焦点摘要块',
    category: '通用展示',
    needsSource: true,
    expandLabel: '焦点详情与动作面板',
    desc: '展示当前核心任务、正在执行的 Agent Step 或重要通告，带底部 2px 极细进度条。',
    standbyHint: 'POST /api/v1/tiles/{id}/data  { code, title, tag, progress }',
    samplePayload: {
      code: 'AGT-04',
      title: '代码审查流水线执行中：分析核心网格引擎提交差异',
      subtitle: 'PIPELINE: CODE-REVIEW · STEP 3/5 · STREAM CONNECTED',
      tag: 'RUNNING',
      rightMetric: '03:42',
      rightLabel: 'ELAPSED',
      progress: 64,
    },
  },
  metric: {
    type: 'metric',
    name: '关键指标与进度',
    category: '通用展示',
    needsSource: true,
    expandLabel: '指标明细与阈值规则',
    desc: '大字号核心数值、比例分子分母、完成率百分比与 3px 极细进度条。',
    standbyHint: '接收 { value, total, percent, meta1, meta2 } 实时渲染核心指标',
    samplePayload: {
      value: '18',
      total: '24',
      percent: 75,
      meta1: 'ACTIVE: 4',
      meta2: 'QUEUE: 2',
    },
  },
  status_grid: {
    type: 'status_grid',
    name: '多节点状态灯阵',
    category: '通用展示',
    needsSource: true,
    expandLabel: '节点健康清单视图',
    desc: '内部 2×2 1px 极细线子网格，展示多服务、多设备或多 Agent 实时在线与构建状态。',
    standbyHint: '接收 nodes[] 数组以内部 2×2 细线子网格展示节点状态',
    samplePayload: {
      nodes: [
        { name: 'AGENT-A', metric: 'TOOL_CALL', label: 'RUNNING', state: 'warn' },
        { name: 'API-GW', metric: '12ms RTT', label: 'HEALTHY', state: 'ok' },
        { name: 'RUNNER', metric: '2/4 SLOTS', label: 'READY', state: 'ok' },
        { name: 'LAN-SSE', metric: 'CONNECTED', label: 'SYNC BUS', state: 'ok' },
      ],
    },
  },
  sparkline: {
    type: 'sparkline',
    name: '实时趋势微图',
    category: '数据展示',
    needsSource: true,
    expandLabel: '高精度曲线与极值统计',
    desc: '实时数值 + 增量变化 + 底部无缝贴边折线面积图，适合负载、延迟、吞吐速率。',
    standbyHint: '接收 series[] 与当前值渲染实时折线面积微图',
    samplePayload: {
      current: '41.2%',
      delta: '-2.1%',
      sub: 'CPU / 15m',
      series: [34, 38, 36, 42, 47, 45, 43, 49, 46, 44, 40, 42, 41.2],
    },
  },
  event_stream: {
    type: 'event_stream',
    name: '实时事件/日志流',
    category: '通用展示',
    needsSource: true,
    expandLabel: '可筛选完整日志控制台',
    desc: '底部无缝推入带时间戳和语义标签的实时事件流，右上附带隐式 SYS [?] 管理触发器。',
    standbyHint: 'POST /api/v1/tiles/{id}/events 底部推入实时日志',
    samplePayload: {
      events: [
        { ts: '09:42:10', tag: 'PUSH', color: 'cyan', msg: 'POST /api/v1/tiles/focus-main/data (200 OK)' },
        { ts: '09:42:11', tag: 'AGT ', color: 'amber', msg: 'agent-04 invoked tool: run_unit_tests' },
        { ts: '09:42:12', tag: 'SYNC', color: 'emerald', msg: 'all external slots updated via LAN push' },
      ],
    },
  },
  semantic_list: {
    type: 'semantic_list',
    name: '语义列表/队列',
    category: '通用展示',
    needsSource: true,
    expandLabel: '完整队列与快捷操作视图',
    desc: '左侧 2px 语义色条 + 等宽编号 + 标题 + 状态徽标，承接任务队列或 Agent 待审批列表。',
    standbyHint: '接收 items[] 渲染高密度语义列表（任务 / Agent 队列）',
    samplePayload: {
      items: [
        { code: 'AGT-04', title: '执行自动化测试并汇总覆盖率报告', badge: 'RUN', level: 'active' },
        { code: 'TSK-19', title: '审批生产环境配置变更请求', badge: 'WAIT', level: 'warn' },
        { code: 'TSK-21', title: '整理平板桌面看板自定义瓦片文档', badge: 'TODO', level: 'normal' },
        { code: 'OPS-08', title: '核查网关 TLS 证书续期状态', badge: 'CRIT', level: 'crit' },
      ],
    },
  },
  kv_card: {
    type: 'kv_card',
    name: '通用键值/跨屏便签',
    category: '通用兜底',
    needsSource: true,
    expandLabel: '结构化 JSON 与跨屏速记面板',
    desc: '万用兜底瓦片：推入任意 JSON 自动渲染等宽键值表；展开支持局域网多端同步速记便签。',
    standbyHint: '接收任意 JSON 键值对象自动渲染等宽信息表',
    samplePayload: {
      endpoint: 'LAN PUSH :3000',
      protocol: 'SSE + HTTP/1.1',
      schema: 'matrix.v1',
      status: 'READY',
    },
  },
  now_playing: {
    type: 'now_playing',
    name: '正在播放媒体 (LAN)',
    category: '局域网协同',
    needsSource: false,
    expandLabel: '四栏跨设备媒体总控台与桥接脚本',
    desc: '展示封面、曲目、律动频谱、实时进度条，支持跨设备反向播放/暂停/切歌/音量控制。',
    standbyHint: 'POST /api/push/media 同步曲目状态',
  },
  telemetry: {
    type: 'telemetry',
    name: '宿主机遥测监控',
    category: '局域网协同',
    needsSource: false,
    expandLabel: '60帧硬件负载、温度与网络吞吐曲线',
    desc: '实时展示宿主机 CPU、内存、核心温度、GPU 与上下行网络速率及双折线微图。',
    standbyHint: 'POST /api/push/telemetry 推送硬件指标',
  },
  pomodoro_todo: {
    type: 'pomodoro_todo',
    name: '任务矩阵与专注计时',
    category: '局域网协同',
    needsSource: false,
    expandLabel: '跨屏番茄钟与 Linear 风任务流转台',
    desc: '支持双击无框录入 (!紧急 ^高优)、点击推送焦点、左滑流转状态、右滑 3s 删除线撤销归档与多屏同步倒计时。',
    standbyHint: '局域网共享任务与番茄钟',
  },
  schedule: {
    type: 'schedule',
    name: '今日日程时间轴',
    category: '局域网协同',
    needsSource: false,
    expandLabel: '全天日程编排与动态时间游标',
    desc: '带 1px 青蓝动态 NOW 当前时间高亮游标线与下一事项倒计时提示，多屏同步更新。',
    standbyHint: '局域网共享日程时间轴',
  },
};

export const TILE_CATALOG_LIST: TilePluginMeta[] = Object.values(TILE_REGISTRY);

export function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeText(
  value: unknown,
  maxLen: number,
  fallback = ''
): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

export function sanitizeCoverUrl(
  value: unknown,
  fallback = '/covers/cover-1.svg'
): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/covers/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.slice(0, 500_000);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function validateAlertLevel(value: unknown, fallback: AlertLevel = 'normal'): AlertLevel {
  if (value === 'normal' || value === 'warning' || value === 'critical') {
    return value;
  }
  return fallback;
}

export function validateSlotGeometry(
  slot: Partial<TileSlot>,
  cols: number,
  rows: number
): { x: number; y: number; w: number; h: number } {
  const safeCols = Math.max(2, Math.min(16, Math.round(cols || 12)));
  const safeRows = Math.max(2, Math.min(12, Math.round(rows || 8)));
  const w = clampNumber(slot.w, 1, safeCols, 3);
  const h = clampNumber(slot.h, 1, safeRows, 2);
  const x = clampNumber(slot.x, 1, Math.max(1, safeCols - w + 1), 1);
  const y = clampNumber(slot.y, 1, Math.max(1, safeRows - h + 1), 1);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

export function validateTelemetryInput(
  raw: Record<string, unknown>,
  prev: TelemetrySnapshot
): TelemetrySnapshot {
  const memoryTotalGb = clampNumber(raw.memoryTotalGb, 1, 2048, prev.memoryTotalGb);
  const memory = Number(clampNumber(raw.memory, 0, 100, prev.memory).toFixed(1));
  const computedUsed = Number(((memory / 100) * memoryTotalGb).toFixed(1));
  const memoryUsedGb =
    raw.memoryUsedGb !== undefined
      ? Number(clampNumber(raw.memoryUsedGb, 0, memoryTotalGb, computedUsed).toFixed(1))
      : computedUsed;

  return {
    ts: Date.now(),
    hostname: sanitizeText(raw.hostname, 48, prev.hostname),
    cpu: Number(clampNumber(raw.cpu, 0, 100, prev.cpu).toFixed(1)),
    memory,
    memoryUsedGb,
    memoryTotalGb,
    temp: Number(clampNumber(raw.temp, 15, 115, prev.temp).toFixed(1)),
    netDownKbps: Math.round(clampNumber(raw.netDownKbps, 0, 10_000_000, prev.netDownKbps)),
    netUpKbps: Math.round(clampNumber(raw.netUpKbps, 0, 10_000_000, prev.netUpKbps)),
    gpu: Number(clampNumber(raw.gpu, 0, 100, prev.gpu).toFixed(1)),
  };
}

export function applyMediaCommand(
  current: MediaTrackState,
  action: MediaControlAction,
  value?: number,
  playlist: MockTrackTemplate[] = MOCK_PLAYLIST
): MediaTrackState {
  const now = Date.now();
  const currentIdx = playlist.findIndex((t) => t.title === current.title);

  switch (action) {
    case 'play':
      return { ...current, isPlaying: true, updatedAt: now };
    case 'pause':
      return { ...current, isPlaying: false, updatedAt: now };
    case 'toggle':
      return { ...current, isPlaying: !current.isPlaying, updatedAt: now };
    case 'next': {
      const nextTrack =
        playlist[(currentIdx + 1 + playlist.length) % playlist.length] || playlist[0];
      return {
        ...current,
        title: nextTrack.title,
        artist: nextTrack.artist,
        album: nextTrack.album,
        coverUrl: nextTrack.coverUrl,
        durationSec: nextTrack.durationSec,
        positionSec: 0,
        isPlaying: true,
        updatedAt: now,
      };
    }
    case 'prev': {
      if (current.positionSec > 10) {
        return { ...current, positionSec: 0, updatedAt: now };
      }
      const prevTrack =
        playlist[(currentIdx - 1 + playlist.length) % playlist.length] || playlist[0];
      return {
        ...current,
        title: prevTrack.title,
        artist: prevTrack.artist,
        album: prevTrack.album,
        coverUrl: prevTrack.coverUrl,
        durationSec: prevTrack.durationSec,
        positionSec: 0,
        isPlaying: true,
        updatedAt: now,
      };
    }
    case 'volume': {
      const vol = Math.round(clampNumber(value, 0, 100, current.volume));
      return { ...current, volume: vol, updatedAt: now };
    }
    case 'seek': {
      const pos = Math.round(clampNumber(value, 0, current.durationSec, current.positionSec));
      return { ...current, positionSec: pos, updatedAt: now };
    }
    default:
      return current;
  }
}

export function computePomodoroRemaining(
  pomodoro: PomodoroState,
  nowMs: number
): { remainingSec: number; completed: boolean } {
  if (!pomodoro.isRunning || !pomodoro.targetEndTime) {
    return {
      remainingSec: Math.max(0, Math.round(pomodoro.remainingSec)),
      completed: false,
    };
  }
  const diffSec = Math.ceil((pomodoro.targetEndTime - nowMs) / 1000);
  if (diffSec <= 0) {
    return { remainingSec: 0, completed: true };
  }
  return { remainingSec: diffSec, completed: false };
}

export function computeTaskVelocity(
  tasks: MatrixTaskItem[],
  archivedCompletedCount: number
): {
  doneCount: number;
  activeCount: number;
  totalCount: number;
  blockedCount: number;
  todoCount: number;
  progressCount: number;
  percent: number;
} {
  const activeCount = tasks.length;
  const doneCount = Math.max(0, archivedCompletedCount);
  const totalCount = doneCount + activeCount;
  const blockedCount = tasks.filter((t) => t.status === 'blocked').length;
  const todoCount = tasks.filter((t) => t.status === 'todo').length;
  const progressCount = tasks.filter((t) => t.status === 'progress').length;
  const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 100;

  return {
    doneCount,
    activeCount,
    totalCount,
    blockedCount,
    todoCount,
    progressCount,
    percent,
  };
}

export function resolveEffectiveScene(
  scenes: SceneConfig[],
  activeGlobalSceneId: string,
  syncMode: SyncMode,
  lockedSceneId: string | null
): SceneConfig {
  const fallback = scenes[0];
  if (syncMode === 'locked' && lockedSceneId) {
    const locked = scenes.find((s) => s.id === lockedSceneId);
    if (locked) return locked;
  }
  return scenes.find((s) => s.id === activeGlobalSceneId) || fallback;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatNetworkRate(kbps: number): { value: string; unit: string } {
  if (kbps >= 1024) {
    return { value: (kbps / 1024).toFixed(2), unit: 'MB/s' };
  }
  return { value: Math.max(0, Math.round(kbps)).toString(), unit: 'KB/s' };
}

export function createDefaultScenes(): SceneConfig[] {
  return [
    // 1. 首次启动默认画面（100% 还原 design_prototype.html：时钟 + 设备信息 + 操作指南 + 待机槽位）
    {
      id: 'default-desk-ready',
      name: '默认大屏就绪矩阵',
      description: '12×8 零假数据真实就绪态：真实时钟、本机信息、操作指南与通用待机槽位',
      isPreset: true,
      cols: 12,
      rows: 8,
      gapPx: 1,
      slots: [
        {
          id: 'clock-anchor',
          type: 'clock',
          title: 'SYSTEM CLOCK',
          x: 1,
          y: 1,
          w: 3,
          h: 3,
          pSpan: 6,
          pMinH: 156,
          source: 'local://clock',
          alert: 'normal',
          data: null,
        },
        {
          id: 'focus-main',
          type: 'focus',
          title: 'FOCUS // 焦点槽位',
          x: 4,
          y: 1,
          w: 6,
          h: 2,
          pSpan: 6,
          pMinH: 132,
          source: 'push://focus-main',
          alert: 'normal',
          data: null,
        },
        {
          id: 'metric-top',
          type: 'metric',
          title: 'METRIC // 关键指标',
          x: 10,
          y: 1,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 132,
          source: 'push://metric-top',
          alert: 'normal',
          data: null,
        },
        {
          id: 'device-info',
          type: 'device_info',
          title: 'DEVICE // 本机信息',
          x: 1,
          y: 4,
          w: 3,
          h: 5,
          pSpan: 6,
          pMinH: 230,
          source: 'local://device',
          alert: 'normal',
          data: null,
        },
        {
          id: 'guide-panel',
          type: 'guide',
          title: 'GUIDE // 操作指南',
          x: 4,
          y: 3,
          w: 3,
          h: 6,
          pSpan: 6,
          pMinH: 260,
          source: 'builtin://guide',
          alert: 'normal',
          data: null,
        },
        {
          id: 'queue-main',
          type: 'semantic_list',
          title: 'QUEUE // 列表槽位',
          x: 7,
          y: 3,
          w: 3,
          h: 6,
          pSpan: 6,
          pMinH: 240,
          source: 'push://queue-main',
          alert: 'normal',
          data: null,
        },
        {
          id: 'status-nodes',
          type: 'status_grid',
          title: 'NODES // 状态灯阵',
          x: 10,
          y: 3,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 136,
          source: 'push://status-nodes',
          alert: 'normal',
          data: null,
        },
        {
          id: 'trend-spark',
          type: 'sparkline',
          title: 'TREND // 趋势微图',
          x: 10,
          y: 5,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 140,
          source: 'push://trend-spark',
          alert: 'normal',
          data: null,
        },
        {
          id: 'event-bus',
          type: 'event_stream',
          title: 'STREAM // 事件总线',
          x: 10,
          y: 7,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 140,
          source: 'push://event-bus',
          alert: 'normal',
          data: null,
        },
      ],
    },

    // 2. 工作专注看板（100% 还原 code_artifact.html 12×8 任务与日程矩阵）
    {
      id: 'scene-focus-work',
      name: '工作专注看板',
      description: '12×8 桌面任务矩阵：实时时钟、焦点计时器、完成率、今日日程轴、双栏待办队列与实时总线',
      isPreset: true,
      cols: 12,
      rows: 8,
      gapPx: 1,
      slots: [
        {
          id: 'cmd-clock',
          type: 'clock',
          title: 'SYNC // LIVE',
          x: 1,
          y: 1,
          w: 3,
          h: 3,
          pSpan: 6,
          pMinH: 156,
          source: 'local://clock',
          alert: 'normal',
          data: null,
        },
        {
          id: 'cmd-focus',
          type: 'pomodoro_todo',
          title: 'CURRENT FOCUS // 当前推进焦点',
          x: 4,
          y: 1,
          w: 6,
          h: 2,
          pSpan: 6,
          pMinH: 136,
          source: 'lan://focus-banner',
          alert: 'normal',
          data: { subMode: 'focus_banner' },
        },
        {
          id: 'cmd-velocity',
          type: 'metric',
          title: 'DAILY VELOCITY // 今日完成',
          x: 10,
          y: 1,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 136,
          source: 'lan://task-velocity',
          alert: 'normal',
          data: null,
        },
        {
          id: 'cmd-schedule',
          type: 'schedule',
          title: 'TIMELINE // 今日日程轴',
          x: 1,
          y: 4,
          w: 3,
          h: 5,
          pSpan: 6,
          pMinH: 240,
          source: 'lan://schedule',
          alert: 'normal',
          data: null,
        },
        {
          id: 'cmd-todo',
          type: 'pomodoro_todo',
          title: 'TODO / NEXT',
          x: 4,
          y: 3,
          w: 3,
          h: 6,
          pSpan: 6,
          pMinH: 290,
          source: 'lan://tasks-todo',
          alert: 'normal',
          data: { subMode: 'todo_column' },
        },
        {
          id: 'cmd-active',
          type: 'pomodoro_todo',
          title: 'ACTIVE / BLOCKED',
          x: 7,
          y: 3,
          w: 3,
          h: 6,
          pSpan: 6,
          pMinH: 290,
          source: 'lan://tasks-active',
          alert: 'normal',
          data: { subMode: 'active_column' },
        },
        {
          id: 'cmd-nodes',
          type: 'status_grid',
          title: 'SERVICES // 状态灯牌',
          x: 10,
          y: 3,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 136,
          source: 'lan://services',
          alert: 'normal',
          data: null,
        },
        {
          id: 'cmd-spark',
          type: 'sparkline',
          title: 'CLUSTER LOAD // 吞吐负载',
          x: 10,
          y: 5,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 140,
          source: 'lan://telemetry-spark',
          alert: 'normal',
          data: null,
        },
        {
          id: 'cmd-stream',
          type: 'event_stream',
          title: 'EVENT STREAM // 实时总线',
          x: 10,
          y: 7,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 140,
          source: 'lan://event-bus',
          alert: 'normal',
          data: null,
        },
      ],
    },

    // 3. 影音副屏总控（12×8 极细线：大尺寸正在播放媒体 + 番茄钟 + 遥测 + 总线）
    {
      id: 'scene-media-desk',
      name: '影音副屏总控',
      description: '12×8 跨屏媒体主控矩阵：封面频谱、反向切歌音量控制、焦点计时与实时设备状态',
      isPreset: true,
      cols: 12,
      rows: 8,
      gapPx: 1,
      slots: [
        {
          id: 'med-clock',
          type: 'clock',
          title: 'SYSTEM CLOCK',
          x: 1,
          y: 1,
          w: 3,
          h: 3,
          pSpan: 6,
          pMinH: 156,
          source: 'local://clock',
          alert: 'normal',
          data: null,
        },
        {
          id: 'med-player',
          type: 'now_playing',
          title: 'NOW PLAYING // 局域网共享媒体',
          x: 4,
          y: 1,
          w: 6,
          h: 5,
          pSpan: 6,
          pMinH: 260,
          source: 'lan://media',
          alert: 'normal',
          data: null,
        },
        {
          id: 'med-telemetry',
          type: 'telemetry',
          title: 'HOST // 主机静音与负载',
          x: 10,
          y: 1,
          w: 3,
          h: 4,
          pSpan: 6,
          pMinH: 210,
          source: 'lan://telemetry',
          alert: 'normal',
          data: null,
        },
        {
          id: 'med-device',
          type: 'device_info',
          title: 'DEVICE // 副屏硬件信息',
          x: 1,
          y: 4,
          w: 3,
          h: 5,
          pSpan: 6,
          pMinH: 220,
          source: 'local://device',
          alert: 'normal',
          data: null,
        },
        {
          id: 'med-focus',
          type: 'pomodoro_todo',
          title: 'FOCUS // 桌面专注与待办',
          x: 4,
          y: 6,
          w: 6,
          h: 3,
          pSpan: 6,
          pMinH: 180,
          source: 'lan://focus-banner',
          alert: 'normal',
          data: { subMode: 'focus_banner' },
        },
        {
          id: 'med-nodes',
          type: 'status_grid',
          title: 'NODES // 音频与节点',
          x: 10,
          y: 5,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 136,
          source: 'lan://services',
          alert: 'normal',
          data: null,
        },
        {
          id: 'med-stream',
          type: 'event_stream',
          title: 'STREAM // 控制事件流',
          x: 10,
          y: 7,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 140,
          source: 'lan://event-bus',
          alert: 'normal',
          data: null,
        },
      ],
    },

    // 4. 硬件监控矩阵（12×8 极细线：全屏高密宿主机性能、温度、吞吐与节点状态）
    {
      id: 'scene-hw-monitor',
      name: '硬件监控矩阵',
      description: '12×8 宿主机全量遥测矩阵：CPU/内存/温度/GPU 曲线、网络上下行速率与多节点健康灯阵',
      isPreset: true,
      cols: 12,
      rows: 8,
      gapPx: 1,
      slots: [
        {
          id: 'hw-clock',
          type: 'clock',
          title: 'SYSTEM CLOCK',
          x: 1,
          y: 1,
          w: 3,
          h: 3,
          pSpan: 6,
          pMinH: 156,
          source: 'local://clock',
          alert: 'normal',
          data: null,
        },
        {
          id: 'hw-telemetry',
          type: 'telemetry',
          title: 'TELEMETRY // 宿主机核心监控',
          x: 4,
          y: 1,
          w: 6,
          h: 5,
          pSpan: 6,
          pMinH: 270,
          source: 'lan://telemetry',
          alert: 'normal',
          data: null,
        },
        {
          id: 'hw-media',
          type: 'now_playing',
          title: 'MEDIA // 后台播放',
          x: 10,
          y: 1,
          w: 3,
          h: 3,
          pSpan: 6,
          pMinH: 180,
          source: 'lan://media',
          alert: 'normal',
          data: null,
        },
        {
          id: 'hw-device',
          type: 'device_info',
          title: 'DEVICE // 副屏终端诊断',
          x: 1,
          y: 4,
          w: 3,
          h: 5,
          pSpan: 6,
          pMinH: 220,
          source: 'local://device',
          alert: 'normal',
          data: null,
        },
        {
          id: 'hw-spark',
          type: 'sparkline',
          title: 'CPU TREND // 处理器采样',
          x: 4,
          y: 6,
          w: 6,
          h: 3,
          pSpan: 6,
          pMinH: 160,
          source: 'lan://telemetry-spark',
          alert: 'normal',
          data: null,
        },
        {
          id: 'hw-nodes',
          type: 'status_grid',
          title: 'NODES // 集群灯阵',
          x: 10,
          y: 4,
          w: 3,
          h: 2,
          pSpan: 3,
          pMinH: 136,
          source: 'lan://services',
          alert: 'normal',
          data: null,
        },
        {
          id: 'hw-stream',
          type: 'event_stream',
          title: 'STREAM // 遥测事件流',
          x: 10,
          y: 6,
          w: 3,
          h: 3,
          pSpan: 3,
          pMinH: 150,
          source: 'lan://event-bus',
          alert: 'normal',
          data: null,
        },
      ],
    },
  ];
}

export function createDefaultTasks(): MatrixTaskItem[] {
  const now = Date.now();
  return [
    {
      id: 'LIN-204',
      title: '重构网关 WebSocket 零拷贝帧解析器与重连状态机',
      status: 'progress',
      priority: 'high',
      createdAt: now - 7200_000,
    },
    {
      id: 'LIN-201',
      title: '修复高分屏平板 1px 极细线奇偶像素舍入对齐',
      status: 'progress',
      priority: 'urgent',
      createdAt: now - 6400_000,
    },
    {
      id: 'LIN-199',
      title: '等待上游风控集群签发生产环境 mTLS 客户端证书',
      status: 'blocked',
      priority: 'high',
      createdAt: now - 5400_000,
    },
    {
      id: 'LIN-205',
      title: '实现局域网 SSE 多副屏毫秒级场景与切歌状态同步',
      status: 'progress',
      priority: 'normal',
      createdAt: now - 4200_000,
    },
    {
      id: 'LIN-206',
      title: '压测单节点并发 SSE 订阅下内存页占用曲线',
      status: 'todo',
      priority: 'urgent',
      createdAt: now - 3600_000,
    },
    {
      id: 'LIN-207',
      title: '校准 OLED 夜间常亮防烧屏 ±1px 微偏移周期',
      status: 'todo',
      priority: 'high',
      createdAt: now - 2800_000,
    },
    {
      id: 'LIN-208',
      title: '联调宿主机 Python / MPRIS 脚本实时推送 CPU 与媒体封面',
      status: 'todo',
      priority: 'high',
      createdAt: now - 1800_000,
    },
    {
      id: 'LIN-209',
      title: '补充副屏独立锁定模式与全局跟随切换集成验证',
      status: 'todo',
      priority: 'normal',
      createdAt: now - 900_000,
    },
  ];
}

export function createDefaultSchedule(): ScheduleItem[] {
  return [
    { id: 'sch-1', time: '09:00', minutes: 540, code: 'SYNC', title: '核心基础设施早间站会' },
    { id: 'sch-2', time: '10:30', minutes: 630, code: 'ARCH', title: '网关零拷贝协议评审' },
    { id: 'sch-3', time: '13:30', minutes: 810, code: 'PERF', title: '集群全链路压测窗口' },
    { id: 'sch-4', time: '16:00', minutes: 960, code: 'REL ', title: 'v2.4.0 灰度金丝雀发布' },
    { id: 'sch-5', time: '18:30', minutes: 1110, code: 'OPS ', title: '遥测节点巡检与日志归档' },
    { id: 'sch-6', time: '21:00', minutes: 1260, code: 'CRON', title: '夜间快照备份与冷热分层' },
  ];
}

export function createDefaultStore(): MatrixPersistedStore {
  return {
    version: 2,
    activeGlobalSceneId: 'default-desk-ready',
    scenes: createDefaultScenes(),
    features: {
      theme: 'oled',
      wakelock: false,
      oledPixelShift: false,
      alertBorderEnabled: true,
      dataSourceMode: 'standby',
      alertThresholdCpu: 85,
      alertThresholdTemp: 80,
    },
    tasks: createDefaultTasks(),
    archivedCompletedCount: 9,
    nextIssueNum: 210,
    schedule: createDefaultSchedule(),
    pomodoro: {
      mode: 'focus',
      durationSec: 25 * 60,
      remainingSec: 25 * 60,
      isRunning: false,
      targetEndTime: null,
      completedSessions: 3,
      focusedTaskId: 'LIN-204',
    },
    quickMemo:
      '点击右下 SYS [?] 或按键盘 ? 呼出瓦片与功能管理页；支持一键替换 12×8 任意槽位、切换 OLED/墨水屏主题及扫码多屏同步。',
    eventLog: [
      { ts: '00:00:01', tag: 'BOOT', color: 'emerald', msg: '12x8 hairline matrix host initialized' },
      { ts: '00:00:02', tag: 'SSE ', color: 'cyan', msg: 'LAN multi-screen broadcast bus ready on :3000' },
    ],
  };
}
