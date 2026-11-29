'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  TILE_CATALOG_LIST,
  TILE_REGISTRY,
  validateSlotGeometry,
} from '@/lib/matrix-logic';
import type {
  AlertLevel,
  FeatureSettings,
  SceneConfig,
  SyncMode,
  TileSlot,
  TileType,
} from '@/lib/matrix-types';

export type ManagerTabId = 'widgets' | 'features' | 'scenes' | 'lan_hub';

interface ManagerDrawerProps {
  open: boolean;
  initialTab?: ManagerTabId;
  initialSelectedSlotId?: string | null;
  scene: SceneConfig;
  scenes: SceneConfig[];
  activeGlobalSceneId: string;
  syncMode: SyncMode;
  lockedSceneId: string | null;
  features: FeatureSettings;
  sseStatus: 'connected' | 'reconnecting';
  onlineScreens: number;
  hostHints: string[];
  lanBaseUrl: string;
  selectedLanHost: string;
  authRequired: boolean;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  isFullscreen: boolean;
  onSelectLanHost: (host: string) => void;
  onClose: () => void;
  onUpdateScene: (updatedScene: SceneConfig) => void;
  onSelectScene: (sceneId: string) => void;
  onSetSyncMode: (mode: SyncMode) => void;
  onCreateCustomScene: (name: string) => void;
  onDeleteCustomScene: (sceneId: string) => void;
  onUpdateFeatures: (patch: Partial<FeatureSettings>) => void;
  onToggleWakeLock: () => void;
  onToggleFullscreen: () => void;
  onTriggerSamplePush: () => Promise<void>;
  onResetStandby: () => Promise<void>;
  onFactoryReset: () => Promise<void>;
}

export function ManagerDrawer({
  open,
  initialTab = 'widgets',
  initialSelectedSlotId = null,
  scene,
  scenes,
  activeGlobalSceneId,
  syncMode,
  lockedSceneId,
  features,
  sseStatus,
  onlineScreens,
  hostHints,
  lanBaseUrl,
  selectedLanHost,
  authRequired,
  wakeLockSupported,
  wakeLockActive,
  isFullscreen,
  onSelectLanHost,
  onClose,
  onUpdateScene,
  onSelectScene,
  onSetSyncMode,
  onCreateCustomScene,
  onDeleteCustomScene,
  onUpdateFeatures,
  onToggleWakeLock,
  onToggleFullscreen,
  onTriggerSamplePush,
  onResetStandby,
  onFactoryReset,
}: ManagerDrawerProps) {
  const [activeTab, setActiveTab] = useState<ManagerTabId>(initialTab);
  const [selectedSlotId, setSelectedSlotId] = useState<string>(
    initialSelectedSlotId || scene.slots[0]?.id || ''
  );
  const [newSceneName, setNewSceneName] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [jsonStatus, setJsonStatus] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setActiveTab(initialTab);
      if (
        initialSelectedSlotId &&
        scene.slots.some((s) => s.id === initialSelectedSlotId)
      ) {
        setSelectedSlotId(initialSelectedSlotId);
      } else if (!scene.slots.some((s) => s.id === selectedSlotId)) {
        setSelectedSlotId(scene.slots[0]?.id || '');
      }
      setJsonText(JSON.stringify(scene, null, 2));
      setJsonStatus(null);
    }, 0);
    return () => clearTimeout(t);
  }, [open, initialTab, initialSelectedSlotId, scene, selectedSlotId]);

  if (!open) return null;

  const selectedSlot: TileSlot =
    scene.slots.find((s) => s.id === selectedSlotId) || scene.slots[0];

  const copySnippet = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const updateSlotInScene = (slotId: string, updater: (prev: TileSlot) => TileSlot) => {
    const nextSlots = scene.slots.map((s) => (s.id === slotId ? updater(s) : s));
    onUpdateScene({
      ...scene,
      slots: nextSlots,
    });
  };

  const handleReplaceSlotType = (newType: TileType) => {
    if (!selectedSlot) return;
    const meta = TILE_REGISTRY[newType];
    updateSlotInScene(selectedSlot.id, (prev) => ({
      ...prev,
      type: newType,
      title: `${newType.toUpperCase()} // ${meta.name}`,
      source: meta.needsSource ? `push://${prev.id}` : `local://${newType}`,
      data: null,
    }));
  };

  const handleSlotGeometryChange = (patch: Partial<TileSlot>) => {
    if (!selectedSlot) return;
    updateSlotInScene(selectedSlot.id, (prev) => {
      const merged = { ...prev, ...patch };
      const geom = validateSlotGeometry(merged, scene.cols, scene.rows);
      return {
        ...merged,
        ...geom,
      };
    });
  };

  const handleAddSlot = () => {
    const idx = scene.slots.length + 1;
    const id = `slot-${idx}-${Math.random().toString(36).slice(2, 5)}`;
    const newSlot: TileSlot = {
      id,
      type: 'kv_card',
      title: `KV_CARD // 扩展槽位 ${idx}`,
      x: 1,
      y: 1,
      w: 3,
      h: 2,
      pSpan: 3,
      pMinH: 140,
      source: `push://${id}`,
      alert: 'normal',
      data: null,
    };
    onUpdateScene({
      ...scene,
      slots: [...scene.slots, newSlot],
    });
    setSelectedSlotId(id);
  };

  const handleRemoveSelectedSlot = () => {
    if (!selectedSlot || scene.slots.length <= 1) return;
    const remaining = scene.slots.filter((s) => s.id !== selectedSlot.id);
    onUpdateScene({
      ...scene,
      slots: remaining,
    });
    setSelectedSlotId(remaining[0]?.id || '');
  };

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<SceneConfig>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.slots)) {
        setJsonStatus({ ok: false, msg: 'JSON 必须包含 slots 数组结构' });
        return;
      }
      const cols = Math.max(4, Math.min(16, Number(parsed.cols || scene.cols)));
      const rows = Math.max(4, Math.min(12, Number(parsed.rows || scene.rows)));
      const sanitizedSlots: TileSlot[] = parsed.slots.map((raw, i) => {
        const type: TileType =
          raw.type && TILE_REGISTRY[raw.type] ? raw.type : 'kv_card';
        const geom = validateSlotGeometry(raw, cols, rows);
        return {
          id: String(raw.id || `slot-${i + 1}`),
          type,
          title: String(raw.title || `${type.toUpperCase()} // ${TILE_REGISTRY[type].name}`),
          ...geom,
          pSpan: raw.pSpan === 3 ? 3 : 6,
          pMinH: Number(raw.pMinH || 150),
          source: String(raw.source || `push://slot-${i + 1}`),
          alert:
            raw.alert === 'warning' || raw.alert === 'critical'
              ? raw.alert
              : 'normal',
          data: raw.data && typeof raw.data === 'object' ? raw.data : null,
        };
      });

      onUpdateScene({
        ...scene,
        name: String(parsed.name || scene.name),
        description: String(parsed.description || scene.description),
        cols,
        rows,
        gapPx: 1,
        slots: sanitizedSlots,
      });
      setJsonStatus({ ok: true, msg: '场景 JSON 已校验并同步至全网在线副屏' });
    } catch {
      setJsonStatus({ ok: false, msg: 'JSON 语法解析失败，请检查括号与引号格式' });
    }
  };

  const curlTelemetry = `curl -X POST ${lanBaseUrl}/api/push/telemetry \\\n  -H "Content-Type: application/json" \\\n  -d '{"hostname":"DESK-HOST","cpu":52.4,"memory":64.8,"temp":59.0,"netDownKbps":6420,"netUpKbps":980}'`;

  const curlMedia = `curl -X POST ${lanBaseUrl}/api/push/media \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Solaris Drift","artist":"Analog Modular","album":"Desk Live","durationSec":248,"positionSec":35,"isPlaying":true}'`;

  const pythonLoopSnippet = `import time, json, urllib.request

HUB = "${lanBaseUrl}"
while True:
    payload = {"hostname": "WORKSTATION", "cpu": 46.2, "memory": 61.5, "temp": 56.4, "netDownKbps": 3840, "netUpKbps": 620}
    req = urllib.request.Request(f"{HUB}/api/push/telemetry", data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=3)
    time.sleep(2)`;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end"
      style={{ backgroundColor: 'rgba(0,0,0,0.62)' }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="瓦片与功能管理抽屉"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:w-[76%] max-w-[840px] h-full border-l flex flex-col"
        style={{
          backgroundColor: 'var(--m-drawer-bg)',
          borderColor: 'var(--m-grid-line)',
        }}
      >
        {/* Top Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b mono-num shrink-0"
          style={{ borderColor: 'var(--m-grid-line)' }}
        >
          <div className="min-w-0">
            <div
              className="text-xs font-bold tracking-wider truncate"
              style={{ color: 'var(--m-cyan)' }}
            >
              WIDGET &amp; FEATURE MANAGER // 瓦片与功能管理页
            </div>
            <div className="text-[11px] mt-0.5 flex items-center gap-2" style={{ color: 'var(--m-text-2)' }}>
              <span>
                {sseStatus === 'connected' ? '● SSE 已连接' : '● 重连中'} ·{' '}
                {onlineScreens} 台副屏在线
              </span>
              <span>·</span>
              <span>当前场景: {scene.name}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
            <button
              type="button"
              disabled={pushBusy}
              onClick={async () => {
                setPushBusy(true);
                await onTriggerSamplePush();
                setPushBusy(false);
              }}
              className="px-2.5 py-1 border cursor-pointer"
              style={{
                borderColor: 'var(--m-cyan)',
                color: 'var(--m-cyan)',
              }}
            >
              ↗ 外部脚本推包联调
            </button>
            <button
              type="button"
              onClick={onResetStandby}
              className="px-2.5 py-1 border cursor-pointer"
              style={{
                borderColor: 'var(--m-grid-line)',
                color: 'var(--m-text-2)',
              }}
            >
              恢复零数据待机态
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 border cursor-pointer"
              style={{
                borderColor: 'var(--m-grid-line)',
                color: 'var(--m-text-1)',
              }}
            >
              ESC 关闭
            </button>
          </div>
        </div>

        {/* 4 Hairline Navigation Tabs */}
        <div
          role="tablist"
          aria-label="管理模块切换"
          className="grid grid-cols-4 border-b mono-num text-xs shrink-0"
          style={{
            borderColor: 'var(--m-grid-line)',
            backgroundColor: 'var(--m-grid-line)',
            gap: '1px',
          }}
        >
          {(
            [
              { id: 'widgets', label: '1. 瓦片管理 (WIDGETS)' },
              { id: 'features', label: '2. 软件功能 (FEATURES)' },
              { id: 'scenes', label: '3. 场景与同步 (SCENES)' },
              { id: 'lan_hub', label: '4. 局域网中枢 (LAN HUB)' },
            ] as Array<{ id: ManagerTabId; label: string }>
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className="py-2.5 px-2 text-center font-semibold cursor-pointer truncate"
                style={{
                  backgroundColor: isActive
                    ? 'var(--m-tile-active)'
                    : 'var(--m-tile-bg)',
                  color: isActive ? 'var(--m-cyan)' : 'var(--m-text-2)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: WIDGETS (12x8 Slot Picker + Geometry Editor + 14-Tile Catalog) */}
        {activeTab === 'widgets' && selectedSlot && (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2 mono-num text-xs">
                <span style={{ color: 'var(--m-text-2)' }}>
                  步骤 A：点击下方 {scene.cols}×{scene.rows} 缩略网格选择要调整或替换的槽位
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddSlot}
                    className="px-2 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer"
                    style={{
                      borderColor: 'var(--m-grid-line)',
                      color: 'var(--m-cyan)',
                    }}
                  >
                    <Plus className="w-3 h-3" /> 新增槽位
                  </button>
                  {scene.slots.length > 1 && (
                    <button
                      type="button"
                      onClick={handleRemoveSelectedSlot}
                      className="px-2 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer"
                      style={{
                        borderColor: 'var(--m-grid-line)',
                        color: 'var(--m-red)',
                      }}
                    >
                      <Trash2 className="w-3 h-3" /> 删除选中
                    </button>
                  )}
                </div>
              </div>

              {/* Interactive 12x8 Thumbnail Matrix */}
              <div
                className="matrix-grid h-[168px] border"
                style={{
                  gridTemplateColumns: `repeat(${scene.cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${scene.rows}, minmax(0, 1fr))`,
                  borderColor: 'var(--m-grid-line)',
                }}
              >
                {scene.slots.map((s) => {
                  const isSel = s.id === selectedSlot.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedSlotId(s.id)}
                      style={{
                        gridColumn: `${s.x} / span ${s.w}`,
                        gridRow: `${s.y} / span ${s.h}`,
                        backgroundColor: isSel
                          ? 'var(--m-tile-active)'
                          : 'var(--m-tile-bg)',
                        outline: isSel ? '1px solid var(--m-cyan)' : 'none',
                        outlineOffset: '-1px',
                      }}
                      className="p-1.5 text-left flex flex-col justify-between overflow-hidden cursor-pointer mono-num"
                    >
                      <span
                        className="text-[10px] font-semibold truncate"
                        style={{
                          color: isSel ? 'var(--m-cyan)' : 'var(--m-text-1)',
                        }}
                      >
                        {s.id}
                      </span>
                      <span
                        className="text-[9px] truncate"
                        style={{ color: 'var(--m-text-3)' }}
                      >
                        {s.type} ({s.w}×{s.h})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Slot Properties & Span Editor */}
            <div
              className="p-3 border space-y-2.5 mono-num text-xs"
              style={{
                borderColor: 'var(--m-grid-line)',
                backgroundColor: 'var(--m-tile-hover)',
              }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <label className="sm:col-span-5 flex items-center gap-2">
                  <span className="shrink-0" style={{ color: 'var(--m-text-3)' }}>
                    标题:
                  </span>
                  <input
                    type="text"
                    aria-label="槽位标题"
                    value={selectedSlot.title}
                    onChange={(e) =>
                      handleSlotGeometryChange({ title: e.target.value })
                    }
                    className="w-full px-2 py-1 border bg-transparent text-xs outline-none"
                    style={{
                      borderColor: 'var(--m-grid-line)',
                      color: 'var(--m-text-1)',
                    }}
                  />
                </label>

                <div className="sm:col-span-7 grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { key: 'x', label: 'X列', max: scene.cols },
                      { key: 'y', label: 'Y行', max: scene.rows },
                      { key: 'w', label: 'W宽', max: scene.cols },
                      { key: 'h', label: 'H高', max: scene.rows },
                    ] as const
                  ).map((dim) => (
                    <label key={dim.key} className="flex items-center gap-1">
                      <span
                        className="text-[10px]"
                        style={{ color: 'var(--m-text-3)' }}
                      >
                        {dim.label}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={dim.max}
                        value={selectedSlot[dim.key]}
                        onChange={(e) =>
                          handleSlotGeometryChange({
                            [dim.key]: Number(e.target.value),
                          })
                        }
                        className="w-full px-1.5 py-1 border bg-transparent text-xs"
                        style={{
                          borderColor: 'var(--m-grid-line)',
                          color: 'var(--m-text-1)',
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--m-row-line)' }}>
                <div className="flex items-center gap-1 text-[10px]">
                  <span style={{ color: 'var(--m-text-3)' }}>快捷跨度:</span>
                  {(
                    [
                      [2, 2],
                      [3, 2],
                      [3, 3],
                      [6, 2],
                      [3, 6],
                      [6, 5],
                    ] as Array<[number, number]>
                  ).map(([w, h]) => (
                    <button
                      key={`${w}x${h}`}
                      type="button"
                      onClick={() => handleSlotGeometryChange({ w, h })}
                      className="px-1.5 py-0.5 border cursor-pointer"
                      style={{
                        borderColor:
                          selectedSlot.w === w && selectedSlot.h === h
                            ? 'var(--m-cyan)'
                            : 'var(--m-grid-line)',
                        color:
                          selectedSlot.w === w && selectedSlot.h === h
                            ? 'var(--m-cyan)'
                            : 'var(--m-text-2)',
                      }}
                    >
                      {w}×{h}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 text-[10px]">
                  <span style={{ color: 'var(--m-text-3)' }}>边线告警:</span>
                  {(['normal', 'warning', 'critical'] as AlertLevel[]).map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() =>
                        updateSlotInScene(selectedSlot.id, (prev) => ({
                          ...prev,
                          alert: lv,
                        }))
                      }
                      className="px-1.5 py-0.5 border cursor-pointer"
                      style={{
                        borderColor:
                          selectedSlot.alert === lv
                            ? 'var(--m-cyan)'
                            : 'var(--m-grid-line)',
                        color:
                          selectedSlot.alert === lv
                            ? 'var(--m-cyan)'
                            : 'var(--m-text-2)',
                      }}
                    >
                      {lv.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 14-Tile Registry Catalog */}
            <div>
              <div
                className="text-xs mono-num mb-2"
                style={{ color: 'var(--m-text-2)' }}
              >
                步骤 B：选择任意内置或局域网协同瓦片替换槽位 [{selectedSlot.id}]（保存即刻同步全网副屏）
              </div>
              <div
                className="grid grid-cols-1 sm:grid-cols-2"
                style={{ backgroundColor: 'var(--m-grid-line)', gap: '1px' }}
              >
                {TILE_CATALOG_LIST.map((w) => {
                  const active = selectedSlot.type === w.type;
                  return (
                    <button
                      key={w.type}
                      type="button"
                      onClick={() => handleReplaceSlotType(w.type)}
                      className="p-3 text-left flex flex-col justify-between cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? 'var(--m-tile-active)'
                          : 'var(--m-tile-bg)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 mono-num text-xs">
                        <span
                          className="font-semibold truncate"
                          style={{
                            color: active ? 'var(--m-cyan)' : 'var(--m-text-1)',
                          }}
                        >
                          {w.name}{' '}
                          <span style={{ color: 'var(--m-text-3)' }}>
                            [{w.type}]
                          </span>
                        </span>
                        <span
                          className="text-[10px] px-1 border shrink-0"
                          style={{
                            borderColor: 'var(--m-grid-line)',
                            color: active ? 'var(--m-cyan)' : 'var(--m-text-3)',
                          }}
                        >
                          {active ? '当前使用' : w.category}
                        </span>
                      </div>
                      <p
                        className="text-[11px] mt-1.5 leading-snug"
                        style={{ color: 'var(--m-text-2)' }}
                      >
                        {w.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: FEATURES */}
        {activeTab === 'features' && (
          <div className="flex-1 overflow-y-auto p-4">
            <div
              className="border"
              style={{
                borderColor: 'var(--m-grid-line)',
                backgroundColor: 'var(--m-grid-line)',
                display: 'grid',
                gap: '1px',
              }}
            >
              {/* Theme Switch */}
              <div
                className="p-3.5 flex items-center justify-between gap-4"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div>
                  <div className="text-xs font-semibold">显示主题引擎 (Theme Engine)</div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-2)' }}>
                    支持纯正暗室 OLED 深邃黑（#09090B）与白天强光高对比墨水屏浅色（#FAFAFA）
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFeatures({
                      theme: features.theme === 'oled' ? 'eink' : 'oled',
                    })
                  }
                  className="px-3 py-1.5 border mono-num text-xs cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--m-cyan)',
                    color: 'var(--m-cyan)',
                  }}
                >
                  {features.theme === 'oled'
                    ? '当前: OLED 深邃黑 (点切浅色)'
                    : '当前: 墨水屏浅色 (点切深色)'}
                </button>
              </div>

              {/* Standby vs Mock Fallback Mode */}
              <div
                className="p-3.5 flex items-center justify-between gap-4"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div>
                  <div className="text-xs font-semibold">
                    通用推送槽位缺省模式 (Standby vs Smart Mock)
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-2)' }}>
                    零假数据诚实待机态等待真实 HTTP 推送；或开启智能模拟流开箱预览全槽位动态效果
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFeatures({
                      dataSourceMode:
                        features.dataSourceMode === 'standby' ? 'mock' : 'standby',
                    })
                  }
                  className="px-3 py-1.5 border mono-num text-xs cursor-pointer shrink-0"
                  style={{
                    borderColor:
                      features.dataSourceMode === 'mock'
                        ? 'var(--m-emerald)'
                        : 'var(--m-grid-line)',
                    color:
                      features.dataSourceMode === 'mock'
                        ? 'var(--m-emerald)'
                        : 'var(--m-text-1)',
                  }}
                >
                  {features.dataSourceMode === 'mock'
                    ? '智能模拟同步流 (MOCK)'
                    : '零假数据待机态 (STANDBY)'}
                </button>
              </div>

              {/* Screen Wake Lock */}
              <div
                className="p-3.5 flex items-center justify-between gap-4"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div>
                  <div className="text-xs font-semibold">
                    屏幕常亮防休眠 (Screen Wake Lock API)
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-2)' }}>
                    防止局域网平板或手机充当桌面副屏时自动锁屏息屏（
                    {wakeLockSupported ? '当前浏览器支持' : '受沙盒策略或设备限制'}）
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleWakeLock}
                  className="px-3 py-1.5 border mono-num text-xs cursor-pointer shrink-0"
                  style={{
                    borderColor: wakeLockActive
                      ? 'var(--m-emerald)'
                      : 'var(--m-grid-line)',
                    color: wakeLockActive
                      ? 'var(--m-emerald)'
                      : 'var(--m-text-2)',
                  }}
                >
                  {wakeLockActive ? '已激活 (ACTIVE)' : '未开启 (点击请求)'}
                </button>
              </div>

              {/* Fullscreen Mode */}
              <div
                className="p-3.5 flex items-center justify-between gap-4"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div>
                  <div className="text-xs font-semibold">
                    无框全屏沉浸显示 (Fullscreen API)
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-2)' }}>
                    隐藏浏览器地址栏与系统状态栏，占满 100vw×100vh（亦可双击时钟块切换）
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="px-3 py-1.5 border mono-num text-xs cursor-pointer shrink-0"
                  style={{
                    borderColor: isFullscreen
                      ? 'var(--m-cyan)'
                      : 'var(--m-grid-line)',
                    color: isFullscreen ? 'var(--m-cyan)' : 'var(--m-text-2)',
                  }}
                >
                  {isFullscreen ? '全屏中 (点击退出)' : '进入全屏'}
                </button>
              </div>

              {/* OLED Pixel Shift */}
              <div
                className="p-3.5 flex items-center justify-between gap-4"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div>
                  <div className="text-xs font-semibold">
                    OLED ±1px 防烧屏像素微偏移
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-2)' }}>
                    每 45 秒执行 ±1px 亚感知微平移，保护 7×24h 常亮 OLED 副屏面板寿命
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFeatures({
                      oledPixelShift: !features.oledPixelShift,
                    })
                  }
                  className="px-3 py-1.5 border mono-num text-xs cursor-pointer shrink-0"
                  style={{
                    borderColor: features.oledPixelShift
                      ? 'var(--m-emerald)'
                      : 'var(--m-grid-line)',
                    color: features.oledPixelShift
                      ? 'var(--m-emerald)'
                      : 'var(--m-text-2)',
                  }}
                >
                  {features.oledPixelShift ? '开启 (ON)' : '关闭 (OFF)'}
                </button>
              </div>

              {/* Alert Hairline Inner Outline */}
              <div
                className="p-3.5 flex flex-wrap items-center justify-between gap-4"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div>
                  <div className="text-xs font-semibold">
                    分级告警 1px 内描边高亮与阈值
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-2)' }}>
                    当推送状态异常或宿主机 CPU ≥ {features.alertThresholdCpu}% / 温度 ≥{' '}
                    {features.alertThresholdTemp}°C 时点亮内描边
                  </div>
                </div>
                <div className="flex items-center gap-2 mono-num text-xs">
                  <label className="flex items-center gap-1">
                    <span className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
                      CPU%
                    </span>
                    <input
                      type="number"
                      min={50}
                      max={99}
                      value={features.alertThresholdCpu}
                      onChange={(e) =>
                        onUpdateFeatures({
                          alertThresholdCpu: Number(e.target.value),
                        })
                      }
                      className="w-14 px-1.5 py-1 border bg-transparent text-xs"
                      style={{
                        borderColor: 'var(--m-grid-line)',
                        color: 'var(--m-text-1)',
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateFeatures({
                        alertBorderEnabled: !features.alertBorderEnabled,
                      })
                    }
                    className="px-3 py-1.5 border cursor-pointer"
                    style={{
                      borderColor: features.alertBorderEnabled
                        ? 'var(--m-emerald)'
                        : 'var(--m-grid-line)',
                      color: features.alertBorderEnabled
                        ? 'var(--m-emerald)'
                        : 'var(--m-text-2)',
                    }}
                  >
                    {features.alertBorderEnabled ? '开启 (ON)' : '关闭 (OFF)'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: SCENES & DECLARATIVE JSON */}
        {activeTab === 'scenes' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Sync Strategy Toggle */}
            <div
              className="p-3.5 border space-y-2"
              style={{
                borderColor: 'var(--m-grid-line)',
                backgroundColor: 'var(--m-tile-hover)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  多屏场景同步策略 (Multi-Screen Sync Policy)
                </span>
                <span className="mono-num text-[10px]" style={{ color: 'var(--m-cyan)' }}>
                  {syncMode === 'follow'
                    ? 'GLOBAL FOLLOW ACTIVE'
                    : `PINNED TO: ${lockedSceneId || scene.id}`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mono-num text-xs">
                <button
                  type="button"
                  onClick={() => onSetSyncMode('follow')}
                  className="p-2.5 border text-left cursor-pointer"
                  style={{
                    borderColor:
                      syncMode === 'follow'
                        ? 'var(--m-cyan)'
                        : 'var(--m-grid-line)',
                    backgroundColor:
                      syncMode === 'follow'
                        ? 'var(--m-tile-active)'
                        : 'var(--m-tile-bg)',
                  }}
                >
                  <div
                    className="font-semibold"
                    style={{
                      color:
                        syncMode === 'follow'
                          ? 'var(--m-cyan)'
                          : 'var(--m-text-1)',
                    }}
                  >
                    全局跟随模式 (推荐)
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-2)' }}>
                    主机或任意终端切屏时，局域网所有在线副屏同步切换
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onSetSyncMode('locked')}
                  className="p-2.5 border text-left cursor-pointer"
                  style={{
                    borderColor:
                      syncMode === 'locked'
                        ? 'var(--m-amber)'
                        : 'var(--m-grid-line)',
                    backgroundColor:
                      syncMode === 'locked'
                        ? 'var(--m-tile-active)'
                        : 'var(--m-tile-bg)',
                  }}
                >
                  <div
                    className="font-semibold"
                    style={{
                      color:
                        syncMode === 'locked'
                          ? 'var(--m-amber)'
                          : 'var(--m-text-1)',
                    }}
                  >
                    本机独立锁定模式
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--m-text-2)' }}>
                    仅本台平板/浏览器固定显示所选场景，不受其他设备干扰
                  </div>
                </button>
              </div>
            </div>

            {/* Scene Preset & Custom Cards */}
            <div>
              <div className="flex items-center justify-between mb-2 mono-num text-xs">
                <span style={{ color: 'var(--m-text-2)' }}>
                  预设与自定义 12×8 极细线场景库（点击立即切换）
                </span>
                <button
                  type="button"
                  onClick={onFactoryReset}
                  className="px-2 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer"
                  style={{
                    borderColor: 'var(--m-grid-line)',
                    color: 'var(--m-text-2)',
                  }}
                >
                  <RotateCcw className="w-3 h-3" /> 恢复默认配置
                </button>
              </div>

              <div
                className="grid grid-cols-1 sm:grid-cols-2"
                style={{ backgroundColor: 'var(--m-grid-line)', gap: '1px' }}
              >
                {scenes.map((sc) => {
                  const isCurrent = sc.id === scene.id;
                  const isGlobal = sc.id === activeGlobalSceneId;
                  return (
                    <div
                      key={sc.id}
                      onClick={() => onSelectScene(sc.id)}
                      className="p-3 flex flex-col justify-between cursor-pointer"
                      style={{
                        backgroundColor: isCurrent
                          ? 'var(--m-tile-active)'
                          : 'var(--m-tile-bg)',
                        outline: isCurrent ? '1px solid var(--m-cyan)' : 'none',
                        outlineOffset: '-1px',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-semibold truncate"
                          style={{
                            color: isCurrent
                              ? 'var(--m-cyan)'
                              : 'var(--m-text-1)',
                          }}
                        >
                          {sc.name}
                        </span>
                        <div className="flex items-center gap-1 shrink-0 mono-num text-[10px]">
                          {isGlobal && (
                            <span
                              className="px-1 border"
                              style={{
                                borderColor: 'var(--m-grid-line)',
                                color: 'var(--m-emerald)',
                              }}
                            >
                              全局激活
                            </span>
                          )}
                          <span style={{ color: 'var(--m-text-3)' }}>
                            {sc.slots.length} 块
                          </span>
                          {!sc.isPreset && (
                            <button
                              type="button"
                              aria-label={`删除场景 ${sc.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteCustomScene(sc.id);
                              }}
                              className="px-1 border cursor-pointer"
                              style={{
                                borderColor: 'var(--m-grid-line)',
                                color: 'var(--m-red)',
                              }}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                      <p
                        className="text-[11px] mt-1 leading-snug"
                        style={{ color: 'var(--m-text-2)' }}
                      >
                        {sc.description}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Create Custom Scene */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSceneName.trim()) return;
                  onCreateCustomScene(newSceneName.trim());
                  setNewSceneName('');
                }}
                className="mt-2 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  aria-label="新建自定义场景名称"
                  value={newSceneName}
                  onChange={(e) => setNewSceneName(e.target.value)}
                  placeholder="基于当前看板克隆新建场景（例如：夜间值守副屏）..."
                  className="flex-1 px-2.5 py-1.5 border bg-transparent text-xs outline-none"
                  style={{
                    borderColor: 'var(--m-grid-line)',
                    color: 'var(--m-text-1)',
                  }}
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 border mono-num text-xs cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--m-cyan)',
                    color: 'var(--m-cyan)',
                  }}
                >
                  + 新建场景
                </button>
              </form>
            </div>

            {/* Declarative Scene JSON Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between mono-num text-xs">
                <span style={{ color: 'var(--m-text-2)' }}>
                  CURRENT SCENE JSON // 声明式场景布局热导出与导入
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copySnippet('scene-json', jsonText)}
                    className="px-2 py-1 border text-[10px] cursor-pointer"
                    style={{
                      borderColor: 'var(--m-grid-line)',
                      color: 'var(--m-cyan)',
                    }}
                  >
                    {copiedKey === 'scene-json' ? '已复制' : '复制 JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyJson}
                    className="px-2.5 py-1 border text-[10px] font-semibold cursor-pointer"
                    style={{
                      borderColor: 'var(--m-cyan)',
                      backgroundColor: 'var(--m-cyan)',
                      color: '#09090B',
                    }}
                  >
                    热应用此 JSON
                  </button>
                </div>
              </div>
              {jsonStatus && (
                <div
                  className="text-[11px] mono-num"
                  style={{
                    color: jsonStatus.ok ? 'var(--m-emerald)' : 'var(--m-red)',
                  }}
                >
                  {jsonStatus.msg}
                </div>
              )}
              <textarea
                aria-label="当前场景声明式 JSON 配置"
                rows={9}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                className="w-full p-2.5 border bg-transparent text-[11px] mono-num outline-none"
                style={{
                  borderColor: 'var(--m-grid-line)',
                  color: 'var(--m-cyan)',
                }}
              />
            </div>
          </div>
        )}

        {/* Tab 4: LAN HUB */}
        {activeTab === 'lan_hub' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Connection Telemetry Strip */}
            <div
              className="grid grid-cols-3 mono-num text-xs"
              style={{ backgroundColor: 'var(--m-grid-line)', gap: '1px' }}
            >
              <div
                className="p-2.5"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
                  SSE STREAM
                </div>
                <div
                  className="font-semibold mt-0.5"
                  style={{
                    color:
                      sseStatus === 'connected'
                        ? 'var(--m-emerald)'
                        : 'var(--m-amber)',
                  }}
                >
                  {sseStatus === 'connected' ? 'CONNECTED' : 'RECONNECTING'}
                </div>
              </div>
              <div
                className="p-2.5"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
                  ONLINE SCREENS
                </div>
                <div className="font-semibold mt-0.5">{onlineScreens} 台在线屏幕</div>
              </div>
              <div
                className="p-2.5"
                style={{ backgroundColor: 'var(--m-tile-bg)' }}
              >
                <div className="text-[10px]" style={{ color: 'var(--m-text-3)' }}>
                  PUSH AUTH
                </div>
                <div className="font-semibold mt-0.5" style={{ color: 'var(--m-cyan)' }}>
                  {authRequired ? 'BEARER TOKEN' : 'LAN OPEN (:3000)'}
                </div>
              </div>
            </div>

            {/* QR Code & LAN IP Selector */}
            <div
              className="p-3.5 border flex flex-col sm:flex-row items-start sm:items-center gap-4"
              style={{
                borderColor: 'var(--m-grid-line)',
                backgroundColor: 'var(--m-tile-hover)',
              }}
            >
              <div
                className="w-28 h-28 p-1.5 border shrink-0 flex items-center justify-center"
                style={{
                  borderColor: 'var(--m-grid-line)',
                  backgroundColor: '#FFFFFF',
                }}
              >
                <img
                  src={`/api/qrcode?text=${encodeURIComponent(lanBaseUrl)}`}
                  alt="局域网扫码直连二维码"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="text-xs font-semibold" style={{ color: 'var(--m-cyan)' }}>
                  局域网多设备共享访问指引（平板 / 手机扫码即连）
                </div>
                <div className="text-[11px] leading-relaxed" style={{ color: 'var(--m-text-2)' }}>
                  若当前浏览器地址为 <code>localhost</code>，请在下方切换或替换为宿主机局域网 IP（如{' '}
                  <code>{hostHints[0] || '192.168.1.100'}</code>），再让平板扫码连接。
                </div>

                {hostHints.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mono-num text-[10px]">
                    <span style={{ color: 'var(--m-text-3)' }}>网卡 IP 候选:</span>
                    {hostHints.map((ip) => (
                      <button
                        key={ip}
                        type="button"
                        onClick={() => onSelectLanHost(ip)}
                        className="px-1.5 py-0.5 border cursor-pointer"
                        style={{
                          borderColor:
                            selectedLanHost === ip
                              ? 'var(--m-cyan)'
                              : 'var(--m-grid-line)',
                          color:
                            selectedLanHost === ip
                              ? 'var(--m-cyan)'
                              : 'var(--m-text-2)',
                        }}
                      >
                        {ip}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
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
                    onClick={() => copySnippet('hub-url', lanBaseUrl)}
                    className="px-2.5 py-1 border text-[11px] mono-num cursor-pointer shrink-0"
                    style={{
                      borderColor: 'var(--m-grid-line)',
                      color: 'var(--m-cyan)',
                    }}
                  >
                    {copiedKey === 'hub-url' ? '已复制' : '复制'}
                  </button>
                </div>
              </div>
            </div>

            {/* Host Media Bridge Downloads */}
            <div
              className="p-3 border flex flex-wrap items-center justify-between gap-2 mono-num text-xs"
              style={{
                borderColor: 'var(--m-grid-line)',
                backgroundColor: 'var(--m-tile-bg)',
              }}
            >
              <div>
                <div className="font-semibold">宿主机系统媒体双向桥接脚本</div>
                <div className="text-[11px]" style={{ color: 'var(--m-text-2)' }}>
                  自动上报桌面正在播放曲目并消费副屏反向切歌/音量队列
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href="/api/bridge/linux-mpris.sh"
                  download="linux-mpris.sh"
                  className="px-2.5 py-1 border text-[11px] flex items-center gap-1"
                  style={{
                    borderColor: 'var(--m-grid-line)',
                    color: 'var(--m-cyan)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" /> linux-mpris.sh
                </a>
                <a
                  href="/api/bridge/windows-smtc.ps1"
                  download="windows-smtc.ps1"
                  className="px-2.5 py-1 border text-[11px] flex items-center gap-1"
                  style={{
                    borderColor: 'var(--m-grid-line)',
                    color: 'var(--m-cyan)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" /> windows-smtc.ps1
                </a>
              </div>
            </div>

            {/* Copyable curl & Python Examples */}
            <div className="space-y-3 mono-num text-xs">
              {[
                {
                  key: 'curl-tel',
                  title: '1. 推送宿主机 CPU / 内存 / 温度 / 网速 (cURL)',
                  code: curlTelemetry,
                },
                {
                  key: 'curl-med',
                  title: '2. 推送当前播放曲目与进度 (cURL)',
                  code: curlMedia,
                },
                {
                  key: 'py-tel',
                  title: '3. Python 3 常驻硬件遥测循环推流示例',
                  code: pythonLoopSnippet,
                },
              ].map((snip) => (
                <div key={snip.key}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px]" style={{ color: 'var(--m-text-2)' }}>
                      {snip.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => copySnippet(snip.key, snip.code)}
                      className="px-2 py-0.5 border text-[10px] flex items-center gap-1 cursor-pointer"
                      style={{
                        borderColor: 'var(--m-grid-line)',
                        color: 'var(--m-cyan)',
                      }}
                    >
                      {copiedKey === snip.key ? (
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
                    {snip.code}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
