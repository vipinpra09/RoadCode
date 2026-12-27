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
    <section className="relative overflow-hidden border-b border-slate-200/80 bg-white py-14 sm:py-20 lg:py-24 dark:border-slate-800/80 dark:bg-black">
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* Left Column: Clear Display Headline + Readable Sans Copy */}
        <motion.div
          className="lg:col-span-5"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
        >
          <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-slate-900 sm:text-5xl lg:text-[3.35rem] dark:text-white">
            Structured CS roadmaps and study notes in one workspace
          </h1>

          <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-400">
            Master DSA, COA, OS, and interviews with interactive roadmaps, free PDF &amp; Excel
            study material, Top 50 company packs, live tech jobs, Gemini AI planning, and 3D study
            breaks.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <Button size="lg" variant="primary" className="px-6">
                {isAuthenticated ? 'Open Workspace' : 'Start Learning Free'}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </Link>
            <a href="#features">
              <Button variant="outline" size="lg" className="px-5">
                Explore Features
              </Button>
            </a>
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-slate-200/80 pt-6 text-xs font-medium text-slate-600 dark:border-slate-800/80 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <Lock className="size-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              Username &amp; password only
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck
                className="size-3.5 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              Strong hashing &amp; private workspaces
            </span>
            <span className="flex items-center gap-1.5">
              <Brain className="size-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              Structured Gemini AI
            </span>
          </div>
        </motion.div>

        {/* Right Column: Clean Framed Interactive Roadmap Preview */}
        <motion.div
          className="lg:col-span-7"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.06, ease: 'easeOut' }}
        >
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-3 shadow-elevated sm:p-4 dark:border-slate-800 dark:bg-[#0B0D12]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex shrink-0 items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30">
                  Live Preview
                </span>
                <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {featuredRoadmap?.title || 'DSA Pattern Roadmap'}
                </span>
              </div>
              {featuredRoadmap && (
                <Link
                  to={`/roadmaps/public/${featuredRoadmap.id}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Maximize2 className="size-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span>Full Page</span>
                </Link>
              )}
            </div>

            {featuredDetailLoading || (!featuredDetail && featuredRoadmap) ? (
              <Skeleton className="h-[460px] w-full rounded-xl" />
            ) : featuredDetail ? (
              <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-black">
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
              <div className="flex h-[340px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-black dark:text-slate-400">
                Interactive DSA Pattern roadmap chart is loading.
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
