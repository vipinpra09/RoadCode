import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Brain, Lock, Maximize2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import type { RoadmapListItem } from '../roadmaps/RoadmapCard';
import { RoadmapVisualizer } from '../roadmaps/RoadmapVisualizer';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';

interface HeroSectionProps {
  isAuthenticated: boolean;
  mlRoadmap: RoadmapListItem | null;
  mlDetail: RoadmapFull | undefined;
  mlDetailLoading: boolean;
  onToast: (opts: { title: string; description?: string }) => void;
}

export function HeroSection({
  isAuthenticated,
  mlRoadmap,
  mlDetail,
  mlDetailLoading,
  onToast,
}: HeroSectionProps) {
  const shouldReduceMotion = useReducedMotion();

  const promptGuestAuth = (actionLabel: string) => {
    onToast({
      title: `Create a free account to ${actionLabel}`,
      description: 'You are exploring the Machine Learning visual chart in guest preview mode.',
    });
  };

  return (
    <section className="relative overflow-hidden border-b border-[var(--rc-border)] bg-[var(--rc-bg)] py-14 sm:py-20 lg:py-24">
      {/* Crisp 1px Architectural Blueprint Grid */}
      <div className="pointer-events-none absolute inset-0 roadcode-studio-grid opacity-100" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
        {/* Left Column */}
        <motion.div
          className="lg:col-span-5"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
          <div className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--rc-primary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--rc-primary)]" aria-hidden="true" />
            <span>Personal Learning Operating System</span>
          </div>

          <h1 className="mt-6 font-display text-[2.25rem] font-extrabold leading-[1.06] tracking-[-0.03em] text-[var(--rc-text)] sm:text-5xl lg:text-[3.35rem]">
            Turn ambitious goals into{' '}
            <span className="roadcode-gradient-text">mapped mastery.</span>
          </h1>

          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[var(--rc-text-secondary)] sm:text-[17px]">
            Build structured learning roadmaps, run focused study sessions, and track real
            progress with server-side Gemini AI—without email, OTP, or social sign-in friction.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button variant="gradient" size="lg" className="h-12 rounded-[10px] px-7 text-[15px]">
                {isAuthenticated ? 'Open Workspace' : 'Start Learning Free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <a href="#features">
              <Button
                variant="outline"
                size="lg"
                className="h-12 rounded-[10px] border-[var(--rc-border)] bg-[var(--rc-surface)] px-6 text-[15px] text-[var(--rc-text)] hover:bg-[var(--rc-bg-secondary)]"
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

        {/* Right Column: Live Interactive & Zoomable ML Visual Chart */}
        <motion.div
          className="lg:col-span-7"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: 'easeOut' }}
        >
          <div className="rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3 shadow-elevated sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rc-border)] pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <Badge variant="blue" className="shrink-0">
                  Free Live Chart
                </Badge>
                <span className="truncate font-display text-sm font-bold text-[var(--rc-text)]">
                  {mlRoadmap?.title || 'Machine Learning Roadmap'}
                </span>
              </div>
              {mlRoadmap && (
                <Link
                  to={`/roadmaps/public/${mlRoadmap.id}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 py-1 text-xs font-semibold text-[var(--rc-text)] transition-colors hover:bg-[var(--rc-bg)]"
                >
                  <Maximize2 className="h-3.5 w-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
                  <span>Full Page</span>
                </Link>
              )}
            </div>

            {mlDetailLoading || (!mlDetail && mlRoadmap) ? (
              <Skeleton className="h-[460px] w-full rounded-xl" />
            ) : mlDetail ? (
              <div className="max-h-[520px] overflow-auto rounded-xl">
                <RoadmapVisualizer
                  roadmap={mlDetail}
                  onStatusChange={() =>
                    isAuthenticated
                      ? onToast({
                          title: 'Open this roadmap in your workspace to update progress',
                        })
                      : promptGuestAuth('track topic status')
                  }
                  onToggleSubtopic={() =>
                    isAuthenticated
                      ? onToast({
                          title: 'Open this roadmap in your workspace to check off subtopics',
                        })
                      : promptGuestAuth('check off subtopics')
                  }
                  onSaveNotes={() =>
                    isAuthenticated
                      ? onToast({
                          title: 'Open this roadmap in your workspace to save notes',
                        })
                      : promptGuestAuth('save study notes')
                  }
                  onStudyTopic={() =>
                    isAuthenticated
                      ? onToast({
                          title: 'Open this roadmap in your workspace to log study sessions',
                        })
                      : promptGuestAuth('log study sessions')
                  }
                  onQuizTopic={() =>
                    isAuthenticated
                      ? onToast({
                          title: 'Open this roadmap in your workspace to take AI quizzes',
                        })
                      : promptGuestAuth('take AI quizzes')
                  }
                />
              </div>
            ) : (
              <div className="flex h-[320px] items-center justify-center rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg)] p-6 text-center text-sm text-[var(--rc-text-muted)]">
                Interactive Machine Learning roadmap chart is loading.
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
