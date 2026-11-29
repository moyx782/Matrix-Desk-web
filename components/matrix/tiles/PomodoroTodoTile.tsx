'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  computePomodoroRemaining,
  formatDuration,
  POMODORO_PRESETS,
} from '@/lib/matrix-logic';
import type {
  MatrixTaskItem,
  PomodoroMode,
  PomodoroState,
  TaskPriority,
  TaskStatus,
  TileSlot,
} from '@/lib/matrix-types';

interface PomodoroTodoTileProps {
  slot: TileSlot;
  pomodoro: PomodoroState;
  tasks: MatrixTaskItem[];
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

export function PomodoroTodoTile({
  slot,
  pomodoro,
  tasks,
  onPomodoroAction,
  onAddTask,
  onCycleTaskStatus,
  onArchiveTask,
}: PomodoroTodoTileProps) {
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [quickInputOpen, setQuickInputOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [completingIds, setCompletingIds] = useState<Record<string, boolean>>({});
  const archiveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!pomodoro.isRunning) return;
    const id = setInterval(() => setTickNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [pomodoro.isRunning]);

  useEffect(() => {
    const timers = archiveTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, []);

  const liveRemaining = pomodoro.isRunning
    ? computePomodoroRemaining(pomodoro, tickNow).remainingSec
    : pomodoro.remainingSec;

  const progressPct =
    pomodoro.durationSec > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((pomodoro.durationSec - liveRemaining) / pomodoro.durationSec) * 100
          )
        )
      : 0;

  const subMode =
    (slot.data?.subMode as 'focus_banner' | 'todo_column' | 'active_column' | undefined) ||
    (slot.w >= 5 && slot.h <= 3 ? 'focus_banner' : 'todo_column');

  /* ========================================================================
     形态 A：顶部焦点推进与同步番茄钟横幅 (focus_banner — 对齐 code_artifact.html)
     ======================================================================== */
  if (subMode === 'focus_banner') {
    const focusedTask =
      tasks.find((t) => t.id === pomodoro.focusedTaskId) || tasks[0] || null;

    const statusBadge = focusedTask
      ? focusedTask.status === 'blocked'
        ? 'BLOCKED'
        : focusedTask.status === 'progress'
          ? 'IN PROGRESS'
          : 'TODO QUEUE'
      : 'STANDBY';

    const prioLabel = focusedTask
      ? focusedTask.priority === 'urgent'
        ? 'PRIORITY: URGENT (P0)'
        : focusedTask.priority === 'high'
          ? 'PRIORITY: HIGH (P1)'
          : 'PRIORITY: NORMAL (P2)'
      : 'PRIORITY: NONE';

    return (
      <div className="flex-1 flex flex-col justify-between p-3.5 relative select-none">
        {/* 顶部栏头 */}
        <div className="flex items-center justify-between gap-2 text-[11px] mono-num">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-block w-1.5 h-3.5 shrink-0"
              style={{ backgroundColor: 'var(--m-cyan)' }}
            />
            <span
              className="font-semibold tracking-wider uppercase truncate"
              style={{ color: 'var(--m-cyan)' }}
            >
              {slot.title}
            </span>
            <span
              className="text-[10px] px-1.5 py-0.5 border shrink-0"
              style={{
                borderColor: 'var(--m-grid-line)',
                color:
                  focusedTask?.status === 'blocked'
                    ? 'var(--m-rose)'
                    : 'var(--m-text-2)',
              }}
            >
              {statusBadge}
            </span>
          </div>
          <span
            className="hidden sm:inline text-[10px] shrink-0"
            style={{ color: 'var(--m-text-3)' }}
          >
            单击右侧计时器启停 · 多屏同步
          </span>
        </div>

        {/* 中部核心焦点任务 + 同步专注计时器 */}
        <div className="flex items-center justify-between gap-4 my-auto">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <span
                className="text-xs font-semibold mono-num px-1.5 py-0.5 border shrink-0"
                style={{
                  backgroundColor: 'var(--m-tile-active)',
                  color: 'var(--m-cyan)',
                  borderColor: 'var(--m-grid-line)',
                }}
              >
                {focusedTask ? focusedTask.id : 'IDLE'}
              </span>
              <h2 className="text-sm sm:text-base lg:text-xl font-semibold truncate">
                {focusedTask
                  ? focusedTask.title
                  : '队列已清空 — 双击待办栏头新建共享任务'}
              </h2>
            </div>
            <div
              className="mt-1.5 flex items-center gap-3 text-[11px] mono-num"
              style={{ color: 'var(--m-text-2)' }}
            >
              <span>{prioLabel}</span>
              <span>·</span>
              <span>
                {POMODORO_PRESETS[pomodoro.mode].label.toUpperCase()} · 第{' '}
                {pomodoro.completedSessions + 1} 轮
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPomodoroAction({ type: 'toggle' });
            }}
            className="flex flex-col items-end justify-center px-3 py-1.5 border cursor-pointer shrink-0"
            style={{
              borderColor: pomodoro.isRunning
                ? 'var(--m-cyan)'
                : 'var(--m-grid-line)',
              backgroundColor: 'var(--m-tile-hover)',
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 ${pomodoro.isRunning ? 'dot-breathe' : ''}`}
                style={{
                  backgroundColor: pomodoro.isRunning
                    ? 'var(--m-cyan)'
                    : 'var(--m-amber)',
                }}
              />
              <span className="text-2xl lg:text-3xl font-bold mono-num leading-none">
                {formatDuration(liveRemaining)}
              </span>
            </div>
            <span
              className="text-[10px] mono-num mt-1"
              style={{ color: 'var(--m-text-3)' }}
            >
              {pomodoro.isRunning ? 'FOCUSING · 点击暂停' : 'READY · 点击专注'}
            </span>
          </button>
        </div>

        {/* 底部贴边 2px 进度细条 */}
        <div
          className="absolute bottom-0 left-0 right-0 h-[2px]"
          style={{ backgroundColor: 'var(--m-row-line)' }}
        >
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${progressPct.toFixed(1)}%`,
              backgroundColor: 'var(--m-cyan)',
            }}
          />
        </div>
      </div>
    );
  }

  /* ========================================================================
     形态 B/C：待办队列 (TODO / NEXT) 或 进行中/阻塞队列 (ACTIVE / BLOCKED)
     ======================================================================== */
  const isActiveColumn = subMode === 'active_column';
  const filteredTasks = isActiveColumn
    ? tasks.filter((t) => t.status === 'progress' || t.status === 'blocked')
    : tasks.filter((t) => t.status === 'todo');

  const openQuickInput = () => {
    setQuickInputOpen(true);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  const commitNewTask = () => {
    let raw = draftTitle.trim();
    if (!raw) {
      setQuickInputOpen(false);
      return;
    }
    let priority: TaskPriority = 'normal';
    if (raw.startsWith('!') || raw.startsWith('！')) {
      priority = 'urgent';
      raw = raw.slice(1).trim();
    } else if (raw.startsWith('^')) {
      priority = 'high';
      raw = raw.slice(1).trim();
    }
    if (raw) {
      onAddTask(raw, priority);
    }
    setDraftTitle('');
    setQuickInputOpen(false);
  };

  const triggerCompleteWithUndo = (taskId: string) => {
    if (completingIds[taskId]) {
      // Undo completion
      clearTimeout(archiveTimersRef.current[taskId]);
      delete archiveTimersRef.current[taskId];
      setCompletingIds((prev) => {
        const copy = { ...prev };
        delete copy[taskId];
        return copy;
      });
      return;
    }

    setCompletingIds((prev) => ({ ...prev, [taskId]: true }));
    archiveTimersRef.current[taskId] = setTimeout(() => {
      delete archiveTimersRef.current[taskId];
      setCompletingIds((prev) => {
        const copy = { ...prev };
        delete copy[taskId];
        return copy;
      });
      onArchiveTask(taskId);
    }, 3000);
  };

  const getLeftBarColor = (t: MatrixTaskItem): string => {
    if (t.status === 'blocked') return 'var(--m-rose)';
    if (t.priority === 'urgent') return 'var(--m-red)';
    if (t.priority === 'high') return 'var(--m-amber)';
    if (t.status === 'progress') return 'var(--m-cyan)';
    return 'transparent';
  };

  const getStatusBadge = (s: TaskStatus): { text: string; color: string } => {
    if (s === 'blocked') return { text: 'BLKD', color: 'var(--m-rose)' };
    if (s === 'progress') return { text: 'PROG', color: 'var(--m-cyan)' };
    return { text: 'TODO', color: 'var(--m-text-2)' };
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative select-none">
      {/* 栏头 */}
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!isActiveColumn) openQuickInput();
        }}
        className="flex items-center justify-between px-3.5 py-2.5 border-b text-[11px] mono-num shrink-0"
        style={{ borderColor: 'var(--m-row-line)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-1.5 h-1.5 shrink-0"
            style={{
              backgroundColor: isActiveColumn
                ? 'var(--m-cyan)'
                : 'var(--m-text-2)',
            }}
          />
          <span className="font-semibold tracking-wider uppercase truncate">
            {slot.title}
          </span>
          <span
            className="px-1.5 shrink-0"
            style={{
              backgroundColor: 'var(--m-tile-hover)',
              color: 'var(--m-text-2)',
            }}
          >
            {filteredTasks.length}
          </span>
        </div>

        {!isActiveColumn ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openQuickInput();
            }}
            className="text-[10px] px-1.5 py-0.5 cursor-pointer shrink-0"
            style={{ color: 'var(--m-cyan)' }}
          >
            + 录入
          </button>
        ) : (
          <span
            className="text-[10px] shrink-0"
            style={{ color: 'var(--m-text-3)' }}
          >
            点行聚焦 · 点标流转
          </span>
        )}
      </div>

      {/* 极简无外框单行快速录入 */}
      {quickInputOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="px-3.5 py-2 border-b shrink-0"
          style={{
            borderColor: 'var(--m-cyan)',
            backgroundColor: 'var(--m-tile-hover)',
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="text-[11px] mono-num font-semibold shrink-0"
              style={{ color: 'var(--m-cyan)' }}
            >
              NEW&gt;
            </span>
            <input
              ref={inputRef}
              type="text"
              aria-label="快速录入共享任务"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitNewTask();
                } else if (e.key === 'Escape') {
                  setQuickInputOpen(false);
                }
              }}
              onBlur={() => {
                setTimeout(() => setQuickInputOpen(false), 160);
              }}
              placeholder="输入任务回车同步 (!紧急 ^高优)..."
              className="w-full bg-transparent text-xs outline-none border-none p-0"
              style={{ color: 'var(--m-text-1)' }}
            />
          </div>
        </div>
      )}

      {/* 任务滚动列表 */}
      <div
        className="flex-1 overflow-y-auto no-scrollbar pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        {filteredTasks.length === 0 ? (
          <div
            className="px-3.5 py-6 text-xs mono-num"
            style={{ color: 'var(--m-text-3)' }}
          >
            ■ 队列暂无事项
          </div>
        ) : (
          filteredTasks.map((task) => {
            const isFocused = pomodoro.focusedTaskId === task.id;
            const isCompleting = Boolean(completingIds[task.id]);
            const badge = getStatusBadge(task.status);

            return (
              <div
                key={task.id}
                onClick={() => {
                  if (isCompleting) {
                    triggerCompleteWithUndo(task.id);
                    return;
                  }
                  onPomodoroAction({ type: 'focus_task', taskId: task.id });
                }}
                onTouchStart={(e) => {
                  if (e.touches.length === 1) {
                    swipeStartRef.current = {
                      x: e.touches[0].clientX,
                      y: e.touches[0].clientY,
                    };
                  }
                }}
                onTouchEnd={(e) => {
                  if (!swipeStartRef.current || e.changedTouches.length === 0)
                    return;
                  const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
                  const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
                  swipeStartRef.current = null;
                  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                    if (dx > 0) triggerCompleteWithUndo(task.id);
                    else onCycleTaskStatus(task.id);
                  }
                }}
                className="relative flex items-center gap-2 pl-3 pr-2.5 py-2 border-b cursor-pointer transition-colors"
                style={{
                  borderColor: 'var(--m-row-line)',
                  backgroundColor: isFocused
                    ? 'var(--m-tile-active)'
                    : 'transparent',
                }}
              >
                <span
                  className="absolute left-0 top-0 bottom-0 w-[2px]"
                  style={{ backgroundColor: getLeftBarColor(task) }}
                />

                <span
                  className={`mono-num text-[11px] font-semibold w-[56px] shrink-0 ${
                    isCompleting ? 'line-through opacity-35' : ''
                  }`}
                  style={{
                    color: isFocused ? 'var(--m-cyan)' : 'var(--m-text-2)',
                  }}
                >
                  {task.id}
                </span>

                <span
                  className={`text-xs truncate flex-1 ${
                    isCompleting ? 'line-through opacity-35' : ''
                  }`}
                >
                  {task.title}
                </span>

                {isCompleting ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerCompleteWithUndo(task.id);
                    }}
                    className="mono-num text-[10px] px-1.5 py-0.5 border shrink-0 cursor-pointer"
                    style={{
                      borderColor: 'var(--m-amber)',
                      color: 'var(--m-amber)',
                    }}
                  >
                    撤销 (3s)
                  </button>
                ) : (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="点击切换状态 (TODO → PROG → BLKD)"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCycleTaskStatus(task.id);
                      }}
                      className="mono-num text-[10px] px-1 py-0.5 border cursor-pointer"
                      style={{
                        borderColor: 'var(--m-grid-line)',
                        color: badge.color,
                      }}
                    >
                      {badge.text}
                    </button>
                    <button
                      type="button"
                      aria-label={`完成任务 ${task.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerCompleteWithUndo(task.id);
                      }}
                      className="mono-num text-[11px] w-6 h-6 border flex items-center justify-center cursor-pointer"
                      style={{
                        borderColor: 'var(--m-grid-line)',
                        color: 'var(--m-text-3)',
                      }}
                    >
                      ✓
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="fade-bottom-mask" />
    </div>
  );
}
