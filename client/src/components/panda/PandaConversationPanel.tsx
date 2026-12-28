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
          className="mb-3 w-[300px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-elevated"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--rc-border)] px-4 py-3">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--rc-text)]">
                Bamboo Companion
              </h2>
              <p className="text-[11px] font-medium text-[var(--rc-primary)]">
                {moodLabel}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onMinimize}
                aria-label="Minimize panda widget"
                title="Minimize"
                className="inline-flex size-7 items-center justify-center rounded-md text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
              >
                <Minus className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close companion panel"
                title="Close"
                className="inline-flex size-7 items-center justify-center rounded-md text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="space-y-4 p-4">
            <p className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3 text-xs leading-relaxed text-[var(--rc-text)]">
              {message}
            </p>

            {progress ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--rc-text-secondary)]">
                    Overall progress
                  </span>
                  <span className="font-bold tabular-nums text-[var(--rc-text)]">
                    {progress.overallPercentage}%
                  </span>
                </div>
                <Progress value={progress.overallPercentage} className="h-2" />

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="flex items-center gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 py-2">
                    <Trophy className="size-3.5 text-[var(--rc-warning)]" aria-hidden="true" />
                    <div>
                      <p className="text-[10px] text-[var(--rc-text-secondary)]">Topics</p>
                      <p className="text-xs font-bold tabular-nums text-[var(--rc-text)]">
                        {progress.completedTopics}/{progress.totalTopics}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 py-2">
                    <Flame className="size-3.5 text-[var(--rc-warning)]" aria-hidden="true" />
                    <div>
                      <p className="text-[10px] text-[var(--rc-text-secondary)]">Streak</p>
                      <p className="text-xs font-bold tabular-nums text-[var(--rc-text)]">
                        {progress.currentStreakDays}d
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[var(--rc-border)] p-3 text-center text-xs text-[var(--rc-text-secondary)]">
                Sign in to track your roadmaps and streaks together.
              </div>
            )}

            {/* Quick Controls */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--rc-border)] pt-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-pressed={preferences.soundEnabled}
                  aria-label={preferences.soundEnabled ? 'Mute panda sounds' : 'Unmute panda sounds'}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-[11px] font-medium text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
                >
                  {preferences.soundEnabled ? (
                    <Volume2 className="size-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
                  ) : (
                    <VolumeX className="size-3.5 text-[var(--rc-text-secondary)]" aria-hidden="true" />
                  )}
                  <span>{preferences.soundEnabled ? 'Sound On' : 'Muted'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleAnimations}
                  aria-pressed={preferences.animationsEnabled}
                  aria-label={preferences.animationsEnabled ? 'Disable panda animations' : 'Enable panda animations'}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-[11px] font-medium text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-wash)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
                >
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  <span>{preferences.animationsEnabled ? 'Motion' : 'Static'}</span>
                </button>
              </div>

              <Link
                to="/settings"
                onClick={onClose}
                aria-label="Open panda mascot settings"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-[var(--rc-border)] text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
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
