import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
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
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#0F172A] text-slate-100 dark:border-slate-800 dark:bg-[#0B0E0C]">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2">
        <span className="text-xs font-semibold text-slate-300">Pseudocode</span>
        <span className="font-mono text-[11px] text-slate-400">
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
                  ? 'bg-blue-500/25 text-white ring-1 ring-blue-400/40 dark:bg-[#6FA37A]/25 dark:ring-[#6FA37A]/40'
                  : 'text-slate-300/90',
              )}
            >
              <span className="w-5 shrink-0 select-none text-right text-slate-500">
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
}) {
  const maxIdx = Math.max(0, totalSteps - 1);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-800 dark:bg-[#141916] sm:flex-row sm:items-center sm:justify-between">
      {/* Transport buttons */}
      <div className="flex items-center justify-center gap-1.5 sm:justify-start">
        <button
          type="button"
          onClick={() => onJump(0)}
          disabled={stepIndex <= 0}
          aria-label="Jump to start"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1D2520]"
        >
          <SkipBack className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => onStep(-1)}
          disabled={stepIndex <= 0}
          aria-label="Previous step"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1D2520]"
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-xs font-semibold text-white shadow-sm shadow-blue-500/25 transition-all hover:from-blue-700 hover:to-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:from-emerald-600 dark:to-teal-600 dark:hover:from-emerald-500 dark:hover:to-teal-500"
        >
          {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          <span>{isPlaying ? 'Pause' : stepIndex >= maxIdx ? 'Replay' : 'Play'}</span>
        </button>
        <button
          type="button"
          onClick={() => onStep(1)}
          disabled={stepIndex >= maxIdx}
          aria-label="Next step"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1D2520]"
        >
          <ChevronRight className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => onJump(maxIdx)}
          disabled={stepIndex >= maxIdx}
          aria-label="Jump to end"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1D2520]"
        >
          <SkipForward className="size-4" />
        </button>
        <button
          type="button"
          onClick={onReset}
          aria-label="Reset visualization"
          title="Reset (R)"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1D2520]"
        >
          <RotateCcw className="size-3.5" />
        </button>
      </div>

      {/* Scrubber */}
      <div className="flex flex-1 items-center gap-3 px-1">
        <input
          type="range"
          min={0}
          max={maxIdx}
          value={stepIndex}
          onChange={(e) => onJump(Number(e.target.value))}
          aria-label="Timeline step scrubber"
          className="h-1.5 flex-1 cursor-pointer accent-blue-600 dark:accent-[#6FA37A]"
        />
        <span className="shrink-0 font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
          {stepIndex + 1}/{totalSteps}
        </span>
      </div>

      {/* Speed control */}
      <div className="flex items-center justify-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0E110F]">
        {SPEEDS.map((s) => (
          <button
            key={s.ms}
            type="button"
            onClick={() => onSpeedChange(s.ms)}
            className={cn(
              'rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors',
              speedMs === s.ms
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1D2520] dark:text-[#EDF1EE]'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
            )}
          >
            {s.label}
          </button>
        ))}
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
    <div className="flex h-full flex-col bg-white dark:bg-[#141916]">
      <div className="flex items-center justify-between border-b border-slate-200/80 px-3.5 py-3 dark:border-slate-800">
        <div>
          <p className="text-sm font-bold text-slate-900 dark:text-[#EDF1EE]">
            {ALL_DSA_PATTERNS.length} DSA Patterns
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Scroll to explore all categories
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close pattern list"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1D2520] lg:hidden"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="border-b border-slate-200/80 p-2.5 dark:border-slate-800">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter patterns…"
            aria-label="Filter DSA patterns"
            className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#0E110F] dark:text-[#EDF1EE] dark:focus:border-[#6FA37A]"
          />
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-2.5">
        {filteredGroups.map((group) => {
          const accent = CATEGORY_ACCENT[group.category];
          return (
            <div key={group.category} className="space-y-1">
              <p className="flex items-center gap-1.5 px-2 text-[11px] font-bold text-slate-600 dark:text-slate-300">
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
                      'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                      active
                        ? cn('font-semibold', accent.activeRow)
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#1D2520]',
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
      <aside className="hidden overflow-hidden rounded-2xl border border-slate-200/90 lg:sticky lg:top-20 lg:flex lg:h-[calc(100vh-6rem)] lg:w-64 lg:shrink-0 lg:flex-col dark:border-slate-800">
        {list}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Select DSA Pattern"
        >
          <div className="fixed inset-0 bg-slate-950/50" onClick={onCloseMobile} />
          <aside className="relative z-10 h-dvh w-72 max-w-[85vw] border-r border-slate-200 shadow-elevated dark:border-slate-800">
            {list}
          </aside>
        </div>
      )}
    </>
  );
}
