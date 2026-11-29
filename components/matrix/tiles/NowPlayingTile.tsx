'use client';

import React, { useState } from 'react';
import {
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '@/lib/matrix-logic';
import type {
  MediaControlAction,
  MediaTrackState,
  TileSlot,
} from '@/lib/matrix-types';

interface NowPlayingTileProps {
  slot: TileSlot;
  media: MediaTrackState;
  onMediaCommand: (action: MediaControlAction, value?: number) => void;
}

export function NowPlayingTile({
  slot,
  media,
  onMediaCommand,
}: NowPlayingTileProps) {
  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null);
  const imgFailed = failedCoverUrl === media.coverUrl;

  const isHero = slot.w >= 5 && slot.h >= 4;
  const progressPct =
    media.durationSec > 0
      ? Math.min(100, Math.max(0, (media.positionSec / media.durationSec) * 100))
      : 0;

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onMediaCommand('seek', Math.round(ratio * media.durationSec));
  };

  return (
    <div className="relative flex-1 flex flex-col justify-between overflow-hidden select-none">
      {/* Subtle Ambient Blurred Cover Backdrop */}
      {!imgFailed && media.coverUrl && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none overflow-hidden"
        >
          <img
            src={media.coverUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setFailedCoverUrl(media.coverUrl)}
            className="w-full h-full object-cover scale-125 blur-2xl opacity-18"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top, var(--m-tile-bg) 18%, transparent 100%)',
            }}
          />
        </div>
      )}

      {/* Top Hairline Header */}
      <div
        className="relative z-10 flex items-center justify-between gap-2 px-3.5 py-2 border-b text-[11px] mono-num shrink-0"
        style={{ borderColor: 'var(--m-row-line)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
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
            {media.sourcePlatform}
          </span>
        </div>

        {/* 4-Bar Audio Rhythm Spectrum */}
        <div
          aria-label={media.isPlaying ? '正在播放' : '已暂停'}
          className="flex items-end gap-0.5 h-3 shrink-0"
        >
          <span
            className={`w-[2px] h-full ${
              media.isPlaying ? 'eq-bar-1' : 'scale-y-25 opacity-40'
            }`}
            style={{ backgroundColor: 'var(--m-cyan)' }}
          />
          <span
            className={`w-[2px] h-full ${
              media.isPlaying ? 'eq-bar-2' : 'scale-y-35 opacity-40'
            }`}
            style={{ backgroundColor: 'var(--m-cyan)' }}
          />
          <span
            className={`w-[2px] h-full ${
              media.isPlaying ? 'eq-bar-3' : 'scale-y-25 opacity-40'
            }`}
            style={{ backgroundColor: 'var(--m-cyan)' }}
          />
          <span
            className={`w-[2px] h-full ${
              media.isPlaying ? 'eq-bar-4' : 'scale-y-30 opacity-40'
            }`}
            style={{ backgroundColor: 'var(--m-cyan)' }}
          />
        </div>
      </div>

      {/* Center Artwork & Metadata */}
      <div className="relative z-10 flex-1 px-3.5 py-2.5 flex items-center gap-3.5 min-h-0">
        <div
          className={`shrink-0 border overflow-hidden flex items-center justify-center ${
            isHero ? 'w-24 h-24 lg:w-28 lg:h-28' : 'w-14 h-14'
          }`}
          style={{
            borderColor: 'var(--m-grid-line)',
            backgroundColor: 'var(--m-tile-hover)',
          }}
        >
          {!imgFailed && media.coverUrl ? (
            <img
              src={media.coverUrl}
              alt={`${media.title} 封面`}
              referrerPolicy="no-referrer"
              onError={() => setFailedCoverUrl(media.coverUrl)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Disc3
              className="w-7 h-7"
              style={{ color: 'var(--m-cyan)' }}
              aria-hidden="true"
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div
            className={`font-semibold truncate ${
              isHero ? 'text-lg lg:text-2xl' : 'text-sm'
            }`}
            style={{ color: 'var(--m-text-1)' }}
          >
            {media.title}
          </div>
          <div
            className="text-xs truncate mt-0.5"
            style={{ color: 'var(--m-text-2)' }}
          >
            {media.artist}
            {media.album ? ` · ${media.album}` : ''}
          </div>

          {/* Hairline Transport Controls */}
          <div
            className="mt-2.5 flex items-center justify-between gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="上一首"
                onClick={() => onMediaCommand('prev')}
                className="w-7 h-7 border flex items-center justify-center cursor-pointer"
                style={{
                  borderColor: 'var(--m-grid-line)',
                  backgroundColor: 'var(--m-tile-bg)',
                  color: 'var(--m-text-1)',
                }}
              >
                <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={media.isPlaying ? '暂停播放' : '开始播放'}
                onClick={() => onMediaCommand('toggle')}
                className="w-8 h-7 border flex items-center justify-center cursor-pointer"
                style={{
                  borderColor: 'var(--m-cyan)',
                  backgroundColor: 'var(--m-cyan)',
                  color: '#09090B',
                }}
              >
                {media.isPlaying ? (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                aria-label="下一首"
                onClick={() => onMediaCommand('next')}
                className="w-7 h-7 border flex items-center justify-center cursor-pointer"
                style={{
                  borderColor: 'var(--m-grid-line)',
                  backgroundColor: 'var(--m-tile-bg)',
                  color: 'var(--m-text-1)',
                }}
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              {isHero && (
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={media.volume === 0 ? '取消静音' : '静音'}
                    onClick={() =>
                      onMediaCommand('volume', media.volume === 0 ? 74 : 0)
                    }
                    className="p-1 cursor-pointer"
                    style={{ color: 'var(--m-text-2)' }}
                  >
                    {media.volume === 0 ? (
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <input
                    type="range"
                    aria-label="媒体音量"
                    min={0}
                    max={100}
                    value={media.volume}
                    onChange={(e) =>
                      onMediaCommand('volume', Number(e.target.value))
                    }
                    className="w-16 h-1 accent-cyan-400 cursor-pointer"
                  />
                  <span
                    className="mono-num text-[10px] w-7 text-right"
                    style={{ color: 'var(--m-text-2)' }}
                  >
                    {media.volume}%
                  </span>
                </div>
              )}

              <span
                className="mono-num text-[11px] whitespace-nowrap"
                style={{ color: 'var(--m-text-2)' }}
              >
                {formatDuration(media.positionSec)} /{' '}
                {formatDuration(media.durationSec)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Edge-to-Edge Seekable 3px Hairline Progress Bar */}
      <div
        role="slider"
        aria-label="媒体播放进度"
        aria-valuemin={0}
        aria-valuemax={media.durationSec}
        aria-valuenow={Math.round(media.positionSec)}
        tabIndex={0}
        onClick={handleSeekClick}
        className="relative z-10 w-full h-[3px] cursor-pointer"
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
