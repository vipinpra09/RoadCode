import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { RoadcodeLogo } from '../layout/RoadcodeLogo';
import { PandaMascot, type PandaState } from './PandaMascot';

export interface AuthLayoutProps {
  pandaState: PandaState;
  lookProgress?: number;
  lookY?: number;
  eyebrow?: string;
  showcaseTitle?: string;
  showcaseSubtitle?: string;
  compactForm?: boolean;
  children: React.ReactNode;
}

export function AuthLayout({
  pandaState,
  lookProgress = 0.5,
  lookY = 0,
  showcaseTitle = 'Learn consistently, one step at a time.',
  showcaseSubtitle = 'Your visual CS roadmaps, study sessions, and progress tracking — all in one calm workspace.',
  compactForm = false,
  children,
}: AuthLayoutProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <main className="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-[var(--rc-bg)] text-[var(--rc-text)]">
      {/* Top navigation bar with RoadCode branding */}
      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--rc-bg)]"
        >
          <RoadcodeLogo />
        </Link>

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--rc-text-secondary)] shadow-sm transition-colors hover:border-[var(--rc-primary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to home
        </Link>
      </header>

      {/* Main split authentication stage */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 pb-10 pt-2 sm:px-6 lg:px-8 lg:py-8">
        <div
          className={cn(
            'grid w-full grid-cols-1 items-center gap-6 lg:gap-10',
            compactForm
              ? 'lg:grid-cols-[1.08fr_0.92fr]'
              : 'lg:grid-cols-[0.94fr_1.06fr]',
          )}
        >
          {/* Left / Top: Interactive Panda Showcase */}
          <motion.section
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Interactive panda illustration"
            className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] px-6 py-5 lg:min-h-[540px] lg:px-10 lg:py-10"
          >
            {/* Delicate corner bamboo silhouette art */}
            <svg
              aria-hidden="true"
              viewBox="0 0 180 280"
              className="pointer-events-none absolute -left-6 bottom-0 h-56 w-36 opacity-[0.14] dark:opacity-[0.18] lg:h-72 lg:w-44"
            >
              <g fill="none" stroke="#2F6F3E" strokeWidth="7" strokeLinecap="round">
                <path d="M 38 280 Q 42 180 34 80" />
                <path d="M 68 280 Q 74 200 80 120" />
              </g>
              <g fill="#3E8A4D">
                <path d="M 34 140 C 56 122, 82 114, 102 120 C 80 134, 56 140, 34 140 Z" />
                <path d="M 36 196 C 14 176, 4 156, 4 134 C 22 152, 32 174, 36 196 Z" />
                <path d="M 78 168 C 102 152, 124 144, 146 150 C 124 166, 102 172, 78 168 Z" />
              </g>
            </svg>

            <svg
              aria-hidden="true"
              viewBox="0 0 160 200"
              className="pointer-events-none absolute -right-4 top-0 h-40 w-32 opacity-[0.12] dark:opacity-[0.15] lg:h-48 lg:w-40"
            >
              <g fill="#2F6F3E">
                <path d="M 160 24 C 124 34, 92 52, 70 78 C 102 68, 134 52, 160 24 Z" />
                <path d="M 160 66 C 130 82, 104 102, 86 126 C 114 114, 140 94, 160 66 Z" />
                <path d="M 136 0 C 116 20, 96 34, 72 44 C 102 38, 124 22, 136 0 Z" />
              </g>
            </svg>

            {/* Decorative soft circle behind the panda */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 h-52 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--rc-surface)] opacity-65 blur-xl sm:h-64 sm:w-64 lg:h-80 lg:w-80 dark:bg-[var(--rc-surface-elevated)] dark:opacity-50"
            />

            {/* Interactive Panda SVG Component */}
            <div className="relative z-10 w-full max-w-[185px] sm:max-w-[235px] lg:max-w-[330px]">
              <PandaMascot
                state={pandaState}
                lookProgress={lookProgress}
                lookY={lookY}
              />
            </div>

            {/* Subtle editorial copy visible on tablet & desktop */}
            <div className="relative z-10 mt-4 hidden max-w-sm text-center sm:block lg:mt-6">
              <p className="font-display text-lg font-bold tracking-tight text-[var(--rc-text)] lg:text-xl">
                {showcaseTitle}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                {showcaseSubtitle}
              </p>
            </div>
          </motion.section>

          {/* Right / Bottom: Authentication Form Card */}
          <motion.section
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto w-full max-w-md lg:max-w-none"
          >
            <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-[var(--rc-shadow)] sm:p-8">
              {children}
            </div>
          </motion.section>
        </div>
      </div>
    </main>
  );
}
