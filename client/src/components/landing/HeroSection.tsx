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
      {/* Subtle Studio Grid & Controlled Ambient Lighting */}
      <div className="pointer-events-none absolute inset-0 roadcode-studio-grid opacity-75" />
      <div className="pointer-events-none absolute -top-32 right-[12%] h-96 w-96 rounded-full bg-blue-500/10 blur-3xl dark:bg-blue-500/15" />
      <div className="pointer-events-none absolute -bottom-24 left-[8%] h-72 w-72 rounded-full bg-violet-500/8 blur-3xl dark:bg-violet-500/12" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
        {/* Left Column */}
        <motion.div
          className="lg:col-span-6"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: 'easeOut' }}
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--rc-primary)] shadow-2xs">
            <Sparkles className="h-3.5 w-3.5 text-[var(--rc-ai)]" aria-hidden="true" />
            <span>Personal Learning Operating System</span>
          </div>

          <h1 className="mt-6 font-display text-[2.25rem] font-extrabold leading-[1.08] tracking-tight text-[var(--rc-text)] sm:text-5xl lg:text-[3.75rem] xl:text-[4rem]">
            Turn ambitious goals into{' '}
            <span className="roadcode-gradient-text">mapped mastery.</span>
          </h1>

          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[var(--rc-text-secondary)] sm:text-[17px]">
            Build structured learning roadmaps, run focused study sessions, and track real
            progress with server-side Gemini AI—without email, OTP, or social sign-in friction.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button variant="gradient" size="lg" className="h-12 rounded-[12px] px-7 text-[15px]">
                {isAuthenticated ? 'Open Workspace' : 'Start Learning Free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <a href="#features">
              <Button
                variant="outline"
                size="lg"
                className="h-12 rounded-[12px] border-[var(--rc-border)] bg-[var(--rc-surface)] px-6 text-[15px] text-[var(--rc-text)] hover:bg-[var(--rc-bg-secondary)]"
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

        {/* Right Column: Layered Midnight Developer Product Mockup */}
        <motion.div
          className="lg:col-span-6"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: 'easeOut' }}
        >
          <div className="rounded-3xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-4 shadow-elevated sm:p-5">
            {/* Window Header */}
            <div className="flex items-center justify-between border-b border-[var(--rc-border)] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                </div>
                <span className="font-mono text-[11px] font-medium text-[var(--rc-text-muted)]">
                  systems-engineering.roadcode
                </span>
              </div>
              <Badge variant="green" className="tabular-nums">
                <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                68% Mastered
              </Badge>
            </div>

            {/* Roadmap Canvas */}
            <div className="mt-4 rounded-2xl border border-[var(--rc-border)] roadcode-dot-canvas p-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {HERO_PHASES.map((col) => (
                  <div
                    key={col.phase}
                    className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)]/95 p-3 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold text-[var(--rc-primary)]">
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
                            'flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px] font-medium',
                            t.status === 'COMPLETED' &&
                              'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200',
                            t.status === 'IN_PROGRESS' &&
                              'border-blue-300 bg-blue-50/80 text-blue-900 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200',
                            t.status === 'NOT_STARTED' &&
                              'border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)]',
                          )}
                        >
                          <span
                            className={cn(
                              'h-1.5 w-1.5 shrink-0 rounded-full',
                              t.status === 'COMPLETED' && 'bg-emerald-500',
                              t.status === 'IN_PROGRESS' && 'bg-blue-500',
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
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-[var(--rc-text-secondary)]">
                    <Clock className="h-3.5 w-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
                    <span className="truncate">
                      <strong className="font-semibold text-[var(--rc-text)]">Session:</strong>{' '}
                      45m Async Loops
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--rc-primary)]">
                    14.5h
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-violet-500/30 bg-violet-500/5 px-3.5 py-2.5 text-xs dark:bg-violet-500/10">
                  <div className="flex items-center gap-2 text-[var(--rc-text-secondary)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--rc-ai)]" aria-hidden="true" />
                    <span className="truncate">
                      <strong className="font-semibold text-[var(--rc-text)]">Zuno AI:</strong>{' '}
                      Quiz &amp; analysis ready
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] font-semibold text-[var(--rc-ai)]">
                    Gemini
                  </span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
