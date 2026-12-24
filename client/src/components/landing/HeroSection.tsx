import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Brain, Lock, Maximize2, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import type { RoadmapListItem } from '../roadmaps/RoadmapCard';
import { RoadmapVisualizer } from '../roadmaps/RoadmapVisualizer';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';

interface HeroSectionProps {
  isAuthenticated: boolean;
  featuredRoadmap: RoadmapListItem | null;
  featuredDetail: RoadmapFull | undefined;
  featuredDetailLoading: boolean;
  onToast: (opts: { title: string; description?: string }) => void;
}

export function HeroSection({
  isAuthenticated,
  featuredRoadmap,
  featuredDetail,
  featuredDetailLoading,
  onToast,
}: HeroSectionProps) {
  const shouldReduceMotion = useReducedMotion();

  const promptGuestAuth = (actionLabel: string) => {
    onToast({
      title: `Create a free account to ${actionLabel}`,
      description: 'You are exploring the DSA Pattern visual chart in guest preview mode.',
    });
  };

  return (
    <section className="relative overflow-hidden border-b border-slate-200/80 bg-white py-14 sm:py-20 lg:py-24 dark:border-slate-800/80 dark:bg-[#080D1A]">
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* Left Column: Bold Condensed Uppercase Headline + Monospace Copy */}
        <motion.div
          className="lg:col-span-5"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        >
          <h1 className="font-condensed text-[3.35rem] font-extrabold uppercase leading-[0.95] tracking-[0.01em] text-[#081C3A] sm:text-[4.25rem] lg:text-[4.85rem] dark:text-white">
            ROADCODE{' '}
            <span className="block text-[#2563EB] dark:text-blue-400">CS ROADMAPS &amp; NOTES</span>
          </h1>

          <p className="mt-6 max-w-lg font-mono text-[15px] leading-[1.7] text-[#1E293B] sm:text-[17px] dark:text-slate-300">
            Master Computer Science with structured Data Structures (DS), COA, OS, and tech
            roadmaps, free downloadable PDF notes, and server-side Gemini AI study planning.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button
                size="lg"
                className="h-12 rounded-[8px] bg-[#081C3A] px-7 font-mono text-sm font-semibold text-white shadow-none hover:bg-[#0F2D5C] dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {isAuthenticated ? 'Open Workspace' : 'Start Learning Free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <a href="#features">
              <Button
                variant="outline"
                size="lg"
                className="h-12 rounded-[8px] border-slate-300 bg-white px-6 font-mono text-sm font-medium text-[#081C3A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Explore Features
              </Button>
            </a>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-slate-200/80 pt-6 font-mono text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[#081C3A] dark:text-blue-400" aria-hidden="true" />
              Username + Password only
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck
                className="h-3.5 w-3.5 text-[#081C3A] dark:text-blue-400"
                aria-hidden="true"
              />
              Argon2id &amp; isolated workspaces
            </span>
            <span className="flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5 text-[#081C3A] dark:text-blue-400" aria-hidden="true" />
              Structured Gemini AI
            </span>
          </div>
        </motion.div>

        {/* Right Column: Deep Navy Dot-Textured Rounded Card */}
        <motion.div
          className="lg:col-span-7"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: 'easeOut' }}
        >
          <div className="mlh-navy-panel rounded-2xl border border-[#12325B] p-4 shadow-elevated sm:p-5">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex shrink-0 items-center rounded-[5px] bg-blue-500/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-blue-200 ring-1 ring-inset ring-blue-400/30">
                  Free Live Chart
                </span>
                <span className="truncate font-mono text-sm font-medium text-white">
                  {featuredRoadmap?.title || 'DSA Pattern Roadmap'}
                </span>
              </div>
              {featuredRoadmap && (
                <Link
                  to={`/roadmaps/public/${featuredRoadmap.id}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-xs font-medium text-white transition-colors hover:bg-white/20"
                >
                  <Maximize2 className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
                  <span>Full Page</span>
                </Link>
              )}
            </div>

            {featuredDetailLoading || (!featuredDetail && featuredRoadmap) ? (
              <Skeleton className="h-[460px] w-full rounded-xl bg-white/10" />
            ) : featuredDetail ? (
              <div className="overflow-hidden rounded-xl bg-white dark:bg-[#0B1120]">
                <RoadmapVisualizer
                  roadmap={featuredDetail}
                  compactPreview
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
              <div className="flex h-[340px] items-center justify-center rounded-xl border border-white/10 bg-white/5 p-6 text-center font-mono text-sm text-blue-100/80">
                Interactive DSA Pattern roadmap chart is loading.
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
