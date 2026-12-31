import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '../../../lib/utils';
import { ALL_DSA_PATTERNS, DSA_PATTERN_GROUPS } from '../engine/registry';
import { DsaPatternDefinition } from '../types';
import { CATEGORY_ACCENT, DIFFICULTY_BADGE_CLASS } from './toneStyles';

export function PseudocodePanel({
  lines,
  activeLine,
}: {
  lines: string[];
  activeLine: number;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-[var(--rc-forest-line)] bg-[var(--rc-forest-deep)] text-[#edf4ec]">
      <div className="flex items-center justify-between border-b border-[var(--rc-forest-line)] px-3.5 py-2">
        <span className="text-xs font-semibold text-[var(--rc-forest-muted)]">Pseudocode</span>
        <span className="font-mono text-[11px] text-[var(--rc-forest-muted)]">
          Line {Math.min(lines.length, activeLine + 1)}
        </span>
      </div>
      <div className="overflow-x-auto p-2.5 font-mono text-xs leading-6 sm:text-[13px]">
        {lines.map((line, idx) => {
          const active = idx === activeLine;
          return (
            <div
              key={idx}
              className={cn(
                'flex gap-3 rounded-md px-2 transition-colors',
                active
                  ? 'bg-[var(--rc-forest)] text-[var(--rc-mint)] ring-1 ring-[#bdeec6]/50'
                  : 'text-[#edf4ec]/90',
              )}
            >
              <span className="w-5 shrink-0 select-none text-right text-[#c4d5ca]/75">
                {idx + 1}
              </span>
              <pre className="whitespace-pre font-mono">{line}</pre>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const SPEEDS = [
  { label: '0.5x', ms: 1600 },
  { label: '1x', ms: 900 },
  { label: '1.5x', ms: 550 },
  { label: '2.5x', ms: 300 },
];

export function PlaybackControls({
  stepIndex,
  totalSteps,
  isPlaying,
  speedMs,
  onTogglePlay,
  onStep,
  onJump,
  onSpeedChange,
  onReset,
  muted = true,
  volume = 0.5,
  onToggleMute,
  onVolumeChange,
}: {
  stepIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  speedMs: number;
  onTogglePlay: () => void;
  onStep: (delta: number) => void;
  onJump: (index: number) => void;
  onSpeedChange: (ms: number) => void;
  onReset: () => void;
  muted?: boolean;
  volume?: number;
  onToggleMute?: () => void;
  onVolumeChange?: (volume: number) => void;
}) {
  const maxIdx = Math.max(0, totalSteps - 1);
  const VolumeIcon = muted || volume <= 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      {/* Transport buttons */}
      <div className="flex items-center justify-center gap-1.5 sm:justify-start">
        <button
          type="button"
          onClick={() => onJump(0)}
          disabled={stepIndex <= 0}
          aria-label="Jump to start"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)] disabled:opacity-40"
        >
          <SkipBack className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => onStep(-1)}
          disabled={stepIndex <= 0}
          aria-label="Previous step"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)] disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--rc-button)] px-4 text-xs font-semibold text-[var(--rc-button-text)] shadow-sm transition-colors hover:bg-[var(--rc-button-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
        >
          {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          <span>{isPlaying ? 'Pause' : stepIndex >= maxIdx ? 'Replay' : 'Play'}</span>
        </button>
        <button
          type="button"
          onClick={() => onStep(1)}
          disabled={stepIndex >= maxIdx}
          aria-label="Next step"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)] disabled:opacity-40"
        >
          <ChevronRight className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => onJump(maxIdx)}
          disabled={stepIndex >= maxIdx}
          aria-label="Jump to end"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)] disabled:opacity-40"
        >
          <SkipForward className="size-4" />
        </button>
        <button
          type="button"
          onClick={onReset}
          aria-label="Reset visualization"
          title="Reset (R)"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)]"
        >
          <RotateCcw className="size-3.5" />
        </button>
      </div>

      {/* Scrubber */}
      <div className="flex min-w-[140px] flex-1 items-center gap-3 px-1">
        <input
          type="range"
          min={0}
          max={maxIdx}
          value={stepIndex}
          onChange={(e) => onJump(Number(e.target.value))}
          aria-label="Timeline step scrubber"
          className="h-1.5 flex-1 cursor-pointer accent-[var(--rc-primary)]"
        />
        <span className="shrink-0 font-mono text-xs font-semibold text-[var(--rc-text-secondary)]">
          {stepIndex + 1}/{totalSteps}
        </span>
      </div>

      {/* Speed & Sound controls */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="flex items-center justify-center gap-1 rounded-lg bg-[var(--rc-bg-secondary)] p-1">
          {SPEEDS.map((s) => (
            <button
              key={s.ms}
              type="button"
              onClick={() => onSpeedChange(s.ms)}
              className={cn(
                'rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors',
                speedMs === s.ms
                  ? 'border border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                  : 'border border-transparent text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        {onToggleMute && onVolumeChange && (
          <div className="flex items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-1.5 py-0.5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              aria-pressed={!muted}
              title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className={cn(
                'inline-flex size-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                muted
                  ? 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]'
                  : 'bg-[var(--rc-surface)] text-[var(--rc-primary)] shadow-sm hover:bg-[var(--rc-wash)]',
              )}
            >
              <VolumeIcon className="size-3.5" aria-hidden="true" />
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Sound effects volume"
              aria-valuetext={`${Math.round(volume * 100)}%`}
              title={`Volume: ${Math.round(volume * 100)}%`}
              className={cn(
                'h-1.5 w-16 cursor-pointer accent-[var(--rc-primary)] transition-opacity sm:w-20',
                muted && 'opacity-60',
              )}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function PatternSidebar({
  selectedId,
  onSelect,
  mobileOpen,
  onCloseMobile,
}: {
  selectedId: string;
  onSelect: (pattern: DsaPatternDefinition) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const [query, setQuery] = useState('');

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DSA_PATTERN_GROUPS;
    return DSA_PATTERN_GROUPS.map((g) => ({
      ...g,
      patterns: g.patterns.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q),
      ),
    })).filter((g) => g.patterns.length > 0);
  }, [query]);

  const list = (
    <div className="flex h-full flex-col bg-[var(--rc-surface)]">
      <div className="flex items-center justify-between border-b border-[var(--rc-border)] px-3.5 py-3">
        <div>
          <p className="text-sm font-bold text-[var(--rc-text)]">
            {ALL_DSA_PATTERNS.length} DSA Patterns
          </p>
          <p className="text-[11px] text-[var(--rc-text-secondary)]">
            Scroll to explore all categories
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close pattern list"
          className="rounded-lg p-1.5 text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] lg:hidden"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="border-b border-[var(--rc-border)] p-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-[var(--rc-placeholder)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter patterns…"
            aria-label="Filter DSA patterns"
            className="h-8 w-full rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] pl-8 pr-2.5 text-xs text-[var(--rc-text)] placeholder:text-[var(--rc-placeholder)] focus:border-[var(--rc-primary)] focus:bg-[var(--rc-surface)] focus:outline-none focus:ring-1 focus:ring-[var(--rc-primary)]"
          />
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-2.5">
        {filteredGroups.map((group) => {
          const accent = CATEGORY_ACCENT[group.category];
          return (
            <div key={group.category} className="space-y-1">
              <p className="flex items-center gap-1.5 px-2 text-[11px] font-bold text-[var(--rc-text-secondary)]">
                <span className={cn('size-2 rounded-full', accent.dot)} />
                <span>{group.category}</span>
              </p>
              {group.patterns.map((p) => {
                const active = p.id === selectedId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelect(p);
                      onCloseMobile();
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                      active
                        ? cn('font-semibold', accent.activeRow)
                        : 'border border-transparent text-[var(--rc-text)] hover:bg-[var(--rc-bg-secondary)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {active && <span className={cn('size-1.5 shrink-0 rounded-full', accent.dot)} />}
                      <span className="truncate">{p.shortName}</span>
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold',
                        DIFFICULTY_BADGE_CLASS[p.difficulty],
                      )}
                    >
                      {p.difficulty === 'Intermediate' ? 'Med' : p.difficulty === 'Beginner' ? 'Easy' : 'Hard'}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden overflow-hidden rounded-xl border border-[var(--rc-border)] lg:sticky lg:top-20 lg:flex lg:h-[calc(100vh-6rem)] lg:w-64 lg:shrink-0 lg:flex-col">
        {list}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Select DSA Pattern"
        >
          <div className="fixed inset-0 bg-[var(--rc-overlay)]" onClick={onCloseMobile} />
          <aside className="relative z-10 h-dvh w-72 max-w-[85vw] border-r border-[var(--rc-border)] shadow-elevated">
            {list}
          </aside>
        </div>
      )}
    </>
  );
}
