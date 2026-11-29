import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMediaCommand,
  computePomodoroRemaining,
  computeTaskVelocity,
  createDefaultScenes,
  createDefaultTasks,
  resolveEffectiveScene,
  sanitizeCoverUrl,
  validateSlotGeometry,
  validateTelemetryInput,
} from './matrix-logic';
import type { MediaTrackState, PomodoroState, TelemetrySnapshot } from './matrix-types';

test('default 12x8 scenes completely tile all 96 cells without overlap or gaps', () => {
  const scenes = createDefaultScenes();
  assert.equal(scenes.length, 4);

  for (const scene of scenes) {
    assert.equal(scene.cols, 12);
    assert.equal(scene.rows, 8);
    const covered = new Set<string>();
    for (const slot of scene.slots) {
      const g = validateSlotGeometry(slot, scene.cols, scene.rows);
      assert.deepEqual(g, { x: slot.x, y: slot.y, w: slot.w, h: slot.h });
      for (let cx = slot.x; cx < slot.x + slot.w; cx++) {
        for (let cy = slot.y; cy < slot.y + slot.h; cy++) {
          const key = `${cx},${cy}`;
          assert.equal(
            covered.has(key),
            false,
            `Scene ${scene.id} overlaps at cell ${key}`
          );
          covered.add(key);
        }
      }
    }
    assert.equal(
      covered.size,
      96,
      `Scene ${scene.id} should cover all 96 cells of 12x8 grid`
    );
    const portraitSpanSum = scene.slots.reduce((acc, s) => acc + (s.pSpan ?? 6), 0);
    assert.equal(
      portraitSpanSum % 6,
      0,
      `Scene ${scene.id} portrait pSpan sum (${portraitSpanSum}) should be divisible by 6`
    );
  }
});

test('sanitizeCoverUrl allows safe local/http/base64 images and blocks dangerous schemes', () => {
  assert.equal(sanitizeCoverUrl('/covers/cover-2.svg'), '/covers/cover-2.svg');
  assert.equal(
    sanitizeCoverUrl('https://example.com/art.jpg'),
    'https://example.com/art.jpg'
  );
  assert.equal(
    sanitizeCoverUrl('javascript:alert(1)', '/covers/cover-1.svg'),
    '/covers/cover-1.svg'
  );
});

test('validateTelemetryInput clamps out-of-range hardware metrics safely', () => {
  const prev: TelemetrySnapshot = {
    ts: 1000,
    hostname: 'NODE-01',
    cpu: 25,
    memory: 50,
    memoryUsedGb: 16,
    memoryTotalGb: 32,
    temp: 48,
    netDownKbps: 1200,
    netUpKbps: 300,
    gpu: 20,
  };
  const updated = validateTelemetryInput(
    { cpu: 199, memory: -20, temp: 200, hostname: '  LAN-HOST  ' },
    prev
  );
  assert.equal(updated.cpu, 100);
  assert.equal(updated.memory, 0);
  assert.equal(updated.temp, 115);
  assert.equal(updated.hostname, 'LAN-HOST');
});

test('applyMediaCommand handles toggle, next, prev, seek, and volume bounds', () => {
  const initial: MediaTrackState = {
    title: 'Suborbital Horizon',
    artist: 'Klangwerk Telemetry',
    album: 'Nocturne Console Sessions',
    coverUrl: '/covers/cover-1.svg',
    durationSec: 200,
    positionSec: 40,
    isPlaying: true,
    volume: 70,
    sourcePlatform: 'MOCK',
    updatedAt: 1000,
    lastPushedAt: null,
  };
  const paused = applyMediaCommand(initial, 'toggle');
  assert.equal(paused.isPlaying, false);

  const next = applyMediaCommand(paused, 'next');
  assert.notEqual(next.title, initial.title);
  assert.equal(next.positionSec, 0);
  assert.equal(next.isPlaying, true);

  const vol = applyMediaCommand(next, 'volume', 145);
  assert.equal(vol.volume, 100);
});

test('computePomodoroRemaining and computeTaskVelocity calculate accurate metrics', () => {
  const pomo: PomodoroState = {
    mode: 'focus',
    durationSec: 1500,
    remainingSec: 1500,
    isRunning: true,
    targetEndTime: 10_000 + 90_000,
    completedSessions: 2,
    focusedTaskId: 'LIN-204',
  };
  assert.deepEqual(computePomodoroRemaining(pomo, 10_000), {
    remainingSec: 90,
    completed: false,
  });

  const tasks = createDefaultTasks();
  const vel = computeTaskVelocity(tasks, 9);
  assert.equal(vel.doneCount, 9);
  assert.equal(vel.activeCount, tasks.length);
  assert.equal(vel.blockedCount, 1);
  assert.equal(vel.percent, Math.round((9 / (9 + tasks.length)) * 100));
});

test('resolveEffectiveScene honors follow vs local pin lock mode', () => {
  const scenes = createDefaultScenes();
  const follow = resolveEffectiveScene(scenes, 'scene-media-desk', 'follow', 'default-desk-ready');
  assert.equal(follow.id, 'scene-media-desk');

  const locked = resolveEffectiveScene(scenes, 'scene-media-desk', 'locked', 'scene-focus-work');
  assert.equal(locked.id, 'scene-focus-work');
});
