import { DSA_VISUALIZER_TITLE } from '@roadcode/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Clock,
  Cpu,
  Layers,
  ListFilter,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LandingFooter } from '../components/landing/LandingFooter';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { SeoHead } from '../components/seo/SeoHead';
import { ALL_DSA_PATTERNS, getDsaPattern } from '../features/dsa-visualizer/engine/registry';
import { StageRouter } from '../features/dsa-visualizer/components/StageRouter';
import {
  PatternSidebar,
  PlaybackControls,
  PseudocodePanel,
} from '../features/dsa-visualizer/components/StudioControls';
import { CATEGORY_ACCENT, DIFFICULTY_BADGE_CLASS } from '../features/dsa-visualizer/components/toneStyles';
import { DsaPatternDefinition } from '../features/dsa-visualizer/types';
import { cn } from '../lib/utils';

const ACTION_BADGE: Record<string, string> = {
  init: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100',
  compare: 'bg-blue-100 text-blue-800 dark:bg-blue-500/25 dark:text-blue-200',
  update: 'bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200',
  push: 'bg-cyan-100 text-cyan-900 dark:bg-cyan-500/25 dark:text-cyan-200',
  pop: 'bg-rose-100 text-rose-800 dark:bg-rose-500/25 dark:text-rose-200',
  swap: 'bg-violet-100 text-violet-800 dark:bg-violet-500/25 dark:text-violet-200',
  visit: 'bg-sky-100 text-sky-900 dark:bg-sky-500/25 dark:text-sky-200',
  found: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200',
  done: 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950',
};

const ACTION_BORDER: Record<string, string> = {
  init: 'border-l-slate-400',
  compare: 'border-l-blue-500',
  update: 'border-l-amber-500',
  push: 'border-l-cyan-500',
  pop: 'border-l-rose-500',
  swap: 'border-l-violet-500',
  visit: 'border-l-sky-500',
  found: 'border-l-emerald-500',
  done: 'border-l-emerald-600',
};

export function DsaVisualizerPage({ standalone = false }: { standalone?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  // Single source of truth: URL search param (?pattern=...) prevents stale-state snap-back
  const pattern = useMemo(
    () => getDsaPattern(searchParams.get('pattern')),
    [searchParams],
  );
  const accent = CATEGORY_ACCENT[pattern.category];

  const [modeByPattern, setModeByPattern] = useState<Record<string, string>>({});
  const [inputDraftByPattern, setInputDraftByPattern] = useState<Record<string, string>>({});
  const [appliedInputByPattern, setAppliedInputByPattern] = useState<Record<string, string>>({});
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(900);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mode = modeByPattern[pattern.id] ?? pattern.modes?.[0]?.id ?? '';
  const customInput =
    inputDraftByPattern[pattern.id] ?? pattern.inputConfig?.defaultValue ?? '';
  const appliedInput =
    appliedInputByPattern[pattern.id] ?? pattern.inputConfig?.defaultValue ?? '';

  const steps = useMemo(
    () => pattern.generateSteps(appliedInput, mode || pattern.modes?.[0]?.id),
    [pattern, appliedInput, mode],
  );
  const currentStep = steps[Math.min(stepIndex, steps.length - 1)] ?? steps[0];

  const handleSelectPattern = useCallback(
    (next: DsaPatternDefinition) => {
      setIsPlaying(false);
      setStepIndex(0);
      setSearchParams({ pattern: next.id }, { replace: true });
    },
    [setSearchParams],
  );

  // Reset step & playback whenever the URL pattern changes externally
  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(false);
  }, [pattern.id]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) return;
    if (stepIndex >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex, steps.length, speedMs]);

  const handleTogglePlay = useCallback(() => {
    if (stepIndex >= steps.length - 1) {
      setStepIndex(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  }, [stepIndex, steps.length]);

  const handleStep = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      setStepIndex((i) => Math.max(0, Math.min(steps.length - 1, i + delta)));
    },
    [steps.length],
  );

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setStepIndex(0);
  }, []);

  const [inputError, setInputError] = useState<{ patternId: string; message: string } | null>(null);
  const activeError = inputError?.patternId === pattern.id ? inputError.message : null;

  const handleStageKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    switch (event.key) {
      case ' ': event.preventDefault(); handleTogglePlay(); break;
      case 'ArrowRight': event.preventDefault(); handleStep(1); break;
      case 'ArrowLeft': event.preventDefault(); handleStep(-1); break;
      case 'r': event.preventDefault(); handleReset(); break;
    }
  };

  const applyCustomInput = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      pattern.generateSteps(customInput, mode);
    } catch (error) {
      setInputError({ patternId: pattern.id, message: error instanceof Error ? error.message : 'Invalid input.' });
      return;
    }
    setInputError(null);
    setAppliedInputByPattern((prev) => ({ ...prev, [pattern.id]: customInput }));
    setStepIndex(0);
    setIsPlaying(false);
  };

  const content = (
    <div className={cn('w-full space-y-5', standalone && 'mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8')}>
      <SeoHead
        title={DSA_VISUALIZER_TITLE}
        description="Visualize core DSA coding interview patterns step-by-step: Two Pointers, Sliding Window, Dutch National Flag, Kadane's, Binary Search, Monotonic Stack, Merge Sort, Trees, Graphs, Dijkstra, Trie, Union-Find, 0/1 Knapsack, and LCS DP."
        canonicalPath="/dsa-visualizer"
      />

      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-[#EDF1EE] sm:text-3xl">
            DSA Pattern Visualizer
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Step through all {ALL_DSA_PATTERNS.length} coding interview patterns with live animations, synchronized pseudocode, and variable watch state.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#141916] dark:text-[#EDF1EE] lg:hidden"
        >
          <ListFilter className="size-4" />
          <span>Patterns ({ALL_DSA_PATTERNS.length})</span>
        </button>
      </div>

      {/* Main Studio Layout */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <PatternSidebar
          selectedId={pattern.id}
          onSelect={handleSelectPattern}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="min-w-0 flex-1 space-y-4">
          {/* Active Pattern Header Card */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-[#141916]">
            <div className={cn('h-1.5 w-full', accent.topBar)} />
            <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EDF1EE] sm:text-xl">
                    {pattern.name}
                  </h2>
                  <span
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-[11px] font-semibold',
                      accent.pill,
                    )}
                  >
                    {pattern.category}
                  </span>
                  <span
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-[11px] font-semibold',
                      DIFFICULTY_BADGE_CLASS[pattern.difficulty],
                    )}
                  >
                    {pattern.difficulty}
                  </span>
                </div>
                <p className="max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
                  {pattern.summary}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs dark:border-blue-500/30 dark:bg-blue-500/10">
                  <Clock className="size-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="text-blue-700/80 dark:text-blue-300/80">Time</span>
                  <code className="font-mono font-bold text-blue-950 dark:text-blue-100">
                    {pattern.timeComplexity}
                  </code>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
                  <Cpu className="size-3.5 text-amber-600 dark:text-amber-400" />
                  <span className="text-amber-700/80 dark:text-amber-300/80">Space</span>
                  <code className="font-mono font-bold text-amber-950 dark:text-amber-100">
                    {pattern.spaceComplexity}
                  </code>
                </div>
              </div>
            </div>

            {/* Optional mode switcher (e.g., Tree BFS/Pre/In/Post) */}
            {pattern.modes && pattern.modes.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800/80">
                {pattern.modes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setModeByPattern((prev) => ({ ...prev, [pattern.id]: m.id }));
                      setStepIndex(0);
                      setIsPlaying(false);
                    }}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                      (mode || pattern.modes?.[0]?.id) === m.id
                        ? 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#0E110F] dark:text-slate-300 dark:hover:bg-[#1D2520]',
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {/* Optional Custom Input Bar */}
            {pattern.inputConfig && (
              <form
                onSubmit={applyCustomInput}
                className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center dark:border-slate-800/80"
              >
                <label
                  htmlFor="dsa-custom-input"
                  className="shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  {pattern.inputConfig.label}:
                </label>
                <input
                  id="dsa-custom-input"
                  type="text"
                  aria-invalid={Boolean(activeError)}
                  aria-describedby={activeError ? 'dsa-input-error' : undefined}
                  value={customInput}
                  onChange={(e) =>
                    setInputDraftByPattern((prev) => ({ ...prev, [pattern.id]: e.target.value }))
                  }
                  placeholder={pattern.inputConfig.placeholder}
                  className="h-9 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#0E110F] dark:text-[#EDF1EE] dark:focus:border-emerald-400"
                />
                <button
                  type="submit"
                  className="h-9 shrink-0 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  Run Input
                </button>
              </form>
            )}
            {activeError && <p role="alert" id="dsa-input-error" className="mt-2 text-xs text-red-600 dark:text-red-300">{activeError}</p>}
            </div>
          </div>

          {/* Interactive Visualization Stage */}
          <div tabIndex={0} role="region" aria-label="DSA visualization" aria-keyshortcuts="Space ArrowLeft ArrowRight R" onKeyDown={handleStageKeyDown} className="roadcode-dot-canvas overflow-hidden rounded-2xl border border-slate-200/90 p-4 sm:p-6 dark:border-slate-800">
            {/* Color legend */}
            <div className="mb-4 flex flex-wrap items-center justify-end gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-blue-500" /> Active
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-amber-400" /> Window / Frontier
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-emerald-500" /> Found / Locked
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-rose-300 dark:bg-rose-800" /> Discarded
              </span>
            </div>

            <div className="flex min-h-[260px] flex-col items-center justify-center">
              <StageRouter visual={currentStep.visual} />
            </div>

            {/* Step Narration Banner */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${pattern.id}-${currentStep.id}`}
                initial={{ opacity: 0.65, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.65, y: -4 }}
                transition={{ duration: 0.16 }}
                className={cn(
                  'mt-5 rounded-xl border border-l-4 border-slate-200/90 bg-white/95 p-3.5 shadow-sm dark:border-slate-700/80 dark:bg-[#141916]/95',
                  ACTION_BORDER[currentStep.action] ?? ACTION_BORDER.init,
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide',
                      ACTION_BADGE[currentStep.action] ?? ACTION_BADGE.init,
                    )}
                  >
                    {currentStep.action}
                  </span>
                  <p className="text-sm font-bold text-slate-900 dark:text-[#EDF1EE]">
                    {currentStep.title}
                  </p>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
                  {currentStep.explanation}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Playback Controls */}
          <PlaybackControls
            stepIndex={stepIndex}
            totalSteps={steps.length}
            isPlaying={isPlaying}
            speedMs={speedMs}
            onTogglePlay={handleTogglePlay}
            onStep={handleStep}
            onJump={(idx) => {
              setIsPlaying(false);
              setStepIndex(idx);
            }}
            onSpeedChange={setSpeedMs}
            onReset={handleReset}
          />

          <p className="hidden text-right font-mono text-[11px] text-slate-500 dark:text-slate-400 sm:block">
            Shortcuts: <kbd className="rounded border border-slate-300 px-1 dark:border-slate-700">Space</kbd> Play/Pause ·{' '}
            <kbd className="rounded border border-slate-300 px-1 dark:border-slate-700">←</kbd>{' '}
            <kbd className="rounded border border-slate-300 px-1 dark:border-slate-700">→</kbd> Step ·{' '}
            <kbd className="rounded border border-slate-300 px-1 dark:border-slate-700">R</kbd> Reset
          </p>

          {/* Bottom Inspector: Pseudocode + Watch / Insights */}
          <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr]">
            <PseudocodePanel lines={pattern.pseudocode} activeLine={currentStep.activeLine} />

            <div className="space-y-4">
              {/* Live Variables */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-[#141916]">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-[#EDF1EE]">
                  <Layers className="size-3.5 text-blue-600 dark:text-[#6FA37A]" />
                  <span>Live State</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {Object.entries(currentStep.variables).map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 dark:border-slate-800 dark:bg-[#0E110F]"
                    >
                      <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {k}
                      </p>
                      <p className="truncate font-mono text-xs font-bold text-slate-900 dark:text-[#EDF1EE]">
                        {String(v)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* When to use & Practice Problems */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-4 dark:border-slate-800 dark:bg-[#141916]">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-[#EDF1EE]">
                  <Sparkles className="size-3.5 text-amber-500 dark:text-[#D6A85E]" />
                  <span>When to recognize this pattern</span>
                </div>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {pattern.whenToUse.map((tip) => (
                    <li key={tip} className="flex gap-2">
                      <span className="text-blue-600 dark:text-[#6FA37A]">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <p className="mb-2 text-xs font-bold text-slate-800 dark:text-[#EDF1EE]">
                    Practice problems
                  </p>
                  <div className="space-y-1.5">
                    {pattern.practiceProblems.map((prob) => (
                      <div
                        key={prob.title}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-[#0E110F]"
                      >
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {prob.leetcode ? `#${prob.leetcode} ` : ''}
                          {prob.title}
                        </span>
                        <span
                          className={cn(
                            'shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold',
                            DIFFICULTY_BADGE_CLASS[prob.difficulty],
                          )}
                        >
                          {prob.difficulty}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (!standalone) return content;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC] dark:bg-[#0E110F]">
      <LandingNavbar />
      <main id="main-content" className="flex-1">
        {content}
      </main>
      <LandingFooter />
    </div>
  );
}
