import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Brain, CheckCircle2, Clock, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

const HERO_PHASES = [
  {
    phase: 'P1',
    title: 'Foundations',
    topics: [
      { name: 'Memory & Pointers', status: 'COMPLETED' as const },
      { name: 'Processes & Threads', status: 'COMPLETED' as const },
    ],
  },
  {
    phase: 'P2',
    title: 'Concurrency',
    topics: [
      { name: 'Mutexes & Atomics', status: 'COMPLETED' as const },
      { name: 'Async Event Loops', status: 'IN_PROGRESS' as const },
    ],
  },
  {
    phase: 'P3',
    title: 'Distributed',
    topics: [
      { name: 'Raft Consensus', status: 'IN_PROGRESS' as const },
      { name: 'Replication Logs', status: 'NOT_STARTED' as const },
    ],
  },
];

export function HeroSection({ isAuthenticated }: { isAuthenticated: boolean }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section className="relative overflow-hidden border-b border-[var(--rc-border)] bg-[var(--rc-bg)] py-16 sm:py-24 lg:py-28">
      {/* Crisp 1px Architectural Blueprint Grid */}
      <div className="pointer-events-none absolute inset-0 roadcode-studio-grid opacity-100" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* Left Column: High-Contrast Swiss Editorial */}
        <motion.div
          className="lg:col-span-6"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
          <h1 className="font-display text-[2.35rem] font-extrabold leading-[1.06] tracking-[-0.035em] text-[var(--rc-text)] sm:text-5xl lg:text-[3.75rem] xl:text-[4rem]">
            Turn ambitious goals into mapped mastery.
          </h1>

          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[var(--rc-text-secondary)] sm:text-[17px]">
            Build structured learning roadmaps, run focused study sessions, and track real
            progress with server-side Gemini AI—without email, OTP, or social sign-in friction.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button
                size="lg"
                className="h-12 rounded-[6px] bg-[var(--rc-primary)] px-7 text-[15px] font-semibold text-white shadow-none transition-colors hover:bg-[var(--rc-primary-hover)]"
              >
                {isAuthenticated ? 'Open Workspace' : 'Start Learning Free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <a href="#features">
              <Button
                variant="outline"
                size="lg"
                className="h-12 rounded-[6px] border-[var(--rc-text)] bg-[var(--rc-surface)] px-6 text-[15px] font-semibold text-[var(--rc-text)] hover:bg-[var(--rc-bg-secondary)] dark:border-[var(--rc-border)]"
              >
                Explore Features
              </Button>
            </a>
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-[var(--rc-border)] pt-6 text-xs font-medium text-[var(--rc-text-muted)]">
            <span className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
              Username + Password only
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--rc-ai)]" aria-hidden="true" />
              Argon2id &amp; isolated workspaces
            </span>
            <span className="flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5 text-[var(--rc-cyan)]" aria-hidden="true" />
              Structured Gemini AI
            </span>
          </div>
        </motion.div>

        {/* Right Column: Swiss Technical Blueprint Schematic */}
        <motion.div
          className="lg:col-span-6"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: 'easeOut' }}
        >
          <div className="rounded-[8px] border border-[var(--rc-text)] bg-[var(--rc-surface)] p-4 shadow-[5px_5px_0_0_var(--rc-text)] dark:border-[var(--rc-border)] dark:shadow-[5px_5px_0_0_var(--rc-border)] sm:p-5">
            {/* Schematic Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rc-border)] pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] font-bold tracking-wider text-[var(--rc-text)]">
                  SPEC // SYSTEMS_PATH
                </span>
                <span className="hidden font-mono text-[10px] text-[var(--rc-text-muted)] sm:inline">
                  systems-engineering.roadcode
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="green" className="rounded-[4px] font-mono text-[10px] tabular-nums">
                  <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                  68% Mastered
                </Badge>
              </div>
            </div>

            {/* Phase & Topic Schematic Grid */}
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {HERO_PHASES.map((col) => (
                <div
                  key={col.phase}
                  className="rounded-[6px] border border-[var(--rc-border)] bg-[var(--rc-bg)] p-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--rc-border)] pb-2">
                    <span className="font-mono text-[10px] font-bold text-[var(--rc-primary)]">
                      {col.phase}
                    </span>
                    <span className="truncate text-xs font-bold text-[var(--rc-text)]">
                      {col.title}
                    </span>
                  </div>
                  <div className="mt-2.5 space-y-1.5">
                    {col.topics.map((t) => (
                      <div
                        key={t.name}
                        className={cn(
                          'flex items-center gap-2 rounded-[4px] border px-2 py-1.5 text-[11px] font-medium',
                          t.status === 'COMPLETED' &&
                            'border-emerald-300 bg-emerald-50/80 text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200',
                          t.status === 'IN_PROGRESS' &&
                            'border-blue-300 bg-blue-50/90 text-blue-950 dark:border-blue-500/45 dark:bg-blue-500/20 dark:text-blue-200',
                          t.status === 'NOT_STARTED' &&
                            'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text-secondary)]',
                        )}
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 shrink-0 rounded-full',
                            t.status === 'COMPLETED' && 'bg-emerald-600 dark:bg-emerald-400',
                            t.status === 'IN_PROGRESS' && 'bg-blue-600 dark:bg-blue-400',
                            t.status === 'NOT_STARTED' && 'bg-slate-400',
                          )}
                        />
                        <span className="truncate">{t.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Study Session & Zuno AI Status Strip */}
            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-[6px] border border-[var(--rc-border)] bg-[var(--rc-bg)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-[var(--rc-text-secondary)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
                  <span className="truncate">
                    <strong className="font-semibold text-[var(--rc-text)]">Session:</strong>{' '}
                    45m Async Loops
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--rc-primary)]">
                  14.5h
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-[6px] border border-violet-500/35 bg-violet-500/5 px-3.5 py-2.5 text-xs dark:bg-violet-500/12">
                <div className="flex items-center gap-2 text-[var(--rc-text-secondary)]">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--rc-ai)]" aria-hidden="true" />
                  <span className="truncate">
                    <strong className="font-semibold text-[var(--rc-text)]">Zuno AI:</strong>{' '}
                    Quiz &amp; analysis ready
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[10px] font-bold text-[var(--rc-ai)]">
                  Gemini
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
