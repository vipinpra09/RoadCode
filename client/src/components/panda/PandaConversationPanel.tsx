import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Flame,
  Minus,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Progress } from '../ui/progress';
import type { PandaPreferences, PandaProgressSnapshot } from './types';

interface PandaConversationPanelProps {
  open: boolean;
  message: string;
  moodLabel: string;
  progress: PandaProgressSnapshot | null;
  preferences: PandaPreferences;
  onClose: () => void;
  onMinimize: () => void;
  onToggleSound: () => void;
  onToggleAnimations: () => void;
}

export function PandaConversationPanel({
  open,
  message,
  moodLabel,
  progress,
  preferences,
  onClose,
  onMinimize,
  onToggleSound,
  onToggleAnimations,
}: PandaConversationPanelProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = preferences.animationsEnabled && !prefersReducedMotion;

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          role="dialog"
          aria-label="Panda learning companion"
          initial={shouldAnimate ? { opacity: 0, y: 12, scale: 0.96 } : { opacity: 1 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={shouldAnimate ? { opacity: 0, y: 10, scale: 0.96 } : { opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="mb-3 w-[300px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-elevated dark:border-slate-700/80 dark:bg-[#141916]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800/80">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-[#EDF1EE]">
                Bamboo Companion
              </h2>
              <p className="text-[11px] font-medium text-emerald-700 dark:text-[#9AC6A4]">
                {moodLabel}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onMinimize}
                aria-label="Minimize panda widget"
                title="Minimize"
                className="inline-flex size-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <Minus className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close companion panel"
                title="Close"
                className="inline-flex size-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="space-y-4 p-4">
            <p className="rounded-xl border border-slate-100 bg-slate-50/90 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800/80 dark:bg-[#0E110F] dark:text-[#C2CEC5]">
              {message}
            </p>

            {progress ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
                    Overall progress
                  </span>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-[#EDF1EE]">
                    {progress.overallPercentage}%
                  </span>
                </div>
                <Progress value={progress.overallPercentage} className="h-2" />

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2 dark:border-slate-800/80 dark:bg-[#0E110F]">
                    <Trophy className="size-3.5 text-amber-500" aria-hidden="true" />
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Topics</p>
                      <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-[#EDF1EE]">
                        {progress.completedTopics}/{progress.totalTopics}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-2 dark:border-slate-800/80 dark:bg-[#0E110F]">
                    <Flame className="size-3.5 text-orange-500" aria-hidden="true" />
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Streak</p>
                      <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-[#EDF1EE]">
                        {progress.currentStreakDays}d
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Sign in to track your roadmaps and streaks together.
              </div>
            )}

            {/* Quick Controls */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-pressed={preferences.soundEnabled}
                  aria-label={preferences.soundEnabled ? 'Mute panda sounds' : 'Unmute panda sounds'}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0E110F] dark:text-slate-200 dark:hover:bg-white/5"
                >
                  {preferences.soundEnabled ? (
                    <Volume2 className="size-3.5 text-emerald-600 dark:text-[#9AC6A4]" aria-hidden="true" />
                  ) : (
                    <VolumeX className="size-3.5 text-slate-400" aria-hidden="true" />
                  )}
                  <span>{preferences.soundEnabled ? 'Sound On' : 'Muted'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleAnimations}
                  aria-pressed={preferences.animationsEnabled}
                  aria-label={preferences.animationsEnabled ? 'Disable panda animations' : 'Enable panda animations'}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0E110F] dark:text-slate-200 dark:hover:bg-white/5"
                >
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  <span>{preferences.animationsEnabled ? 'Motion' : 'Static'}</span>
                </button>
              </div>

              <Link
                to="/settings"
                onClick={onClose}
                aria-label="Open panda mascot settings"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
              >
                <Settings className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
