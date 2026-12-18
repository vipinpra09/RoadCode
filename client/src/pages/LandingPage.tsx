import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Brain,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  GitFork,
  Layers,
  Lock,
  Maximize2,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { UpcomingPlansSection } from '../components/plans/UpcomingPlansSection';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { RoadmapMiniDiagram } from '../components/roadmaps/RoadmapMiniDiagram';
import { RoadmapSubjectIllustration } from '../components/roadmaps/RoadmapSubjectIllustration';
import { RoadmapVisualizer } from '../components/roadmaps/RoadmapVisualizer';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { DIFFICULTY_LABELS, cn } from '../lib/utils';
import type { RoadmapFull } from './RoadmapDetailPage';

const faqs = [
  {
    q: 'Why does ROADCODE only ask for a username and password?',
    a: 'ROADCODE is built for distraction-free, privacy-respecting learning. No email address, phone number, OTP, or social OAuth account is required to create roadmaps or track your study progress.',
  },
  {
    q: 'How can I recover my account without an email address?',
    a: 'During registration, ROADCODE generates a one-time recovery code that you can copy or download. Only its cryptographic hash is stored on the server. If you lose both your password and recovery code, account recovery cannot be guaranteed.',
  },
  {
    q: 'Does Zuno AI overwrite my custom roadmaps?',
    a: 'Never. Whether you generate a new roadmap or ask Zuno AI to improve an existing one, ROADCODE displays an editable structured preview first and only saves changes after you confirm.',
  },
  {
    q: 'How is roadmap progress calculated?',
    a: 'Progress is always computed dynamically from your actual topic statuses (Completed Topics / Total Topics × 100) rather than an arbitrary editable number.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { toast } = useToast();
  const shouldReduceMotion = useReducedMotion();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showMlChart, setShowMlChart] = useState(false);

  const mlCatalogQuery = useQuery({
    queryKey: ['public-ml-roadmap-landing'],
    queryFn: () =>
      apiRequest<{ items: RoadmapListItem[] }>(
        '/roadmaps/public?category=Machine%20Learning&limit=1',
      ),
  });

  const mlRoadmap = mlCatalogQuery.data?.items?.[0] || null;

  const mlDetailQuery = useQuery({
    queryKey: ['public-roadmap-detail', mlRoadmap?.id],
    queryFn: () => apiRequest<RoadmapFull>(`/roadmaps/public/${mlRoadmap!.id}`),
    enabled: Boolean(mlRoadmap?.id && showMlChart),
  });

  const promptGuestAuth = (actionLabel: string) => {
    toast({
      title: `Create a free account to ${actionLabel}`,
      description: 'You are exploring the Machine Learning visual chart in guest preview mode.',
    });
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-navy-900 dark:bg-[#060A14] dark:text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B101D]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-xl">
            <RoadcodeLogo />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-8 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex">
            <a href="#features" className="transition-colors hover:text-navy-900 dark:hover:text-white">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-navy-900 dark:hover:text-white">
              How it works
            </a>
            <a href="#zuno-ai" className="transition-colors hover:text-navy-900 dark:hover:text-white">
              Zuno AI
            </a>
            <a href="#plans" className="transition-colors hover:text-navy-900 dark:hover:text-white">
              Plans
            </a>
            <a href="#faq" className="transition-colors hover:text-navy-900 dark:hover:text-white">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              title={isDark ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700/80 dark:bg-[#11192C] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span className="hidden sm:inline">Day</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  <span className="hidden sm:inline">Night</span>
                </>
              )}
            </button>

            {user ? (
              <Link to="/dashboard">
                <Button variant="gradient">Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost">Log in</Button>
                </Link>
                <Link to="/register">
                  <Button variant="gradient">Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section: Asymmetric Split with Live Roadmap Canvas */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-white py-16 dark:border-slate-800/80 dark:bg-[#080D1A] sm:py-24">
        <div className="pointer-events-none absolute inset-0 roadcode-studio-grid opacity-70" />
        <div className="pointer-events-none absolute -top-28 right-1/4 h-80 w-80 rounded-full bg-blue-500/10 blur-3xl dark:bg-blue-500/15" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <motion.div
            className="lg:col-span-6"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/90 px-3.5 py-1 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Personal Learning Operating System
            </div>

            <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-navy-900 dark:text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
              Turn ambitious goals into{' '}
              <span className="roadcode-gradient-text">mapped mastery.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
              Build structured learning roadmaps, run focused study sessions, and track real
              progress with server-side Gemini AI—without email, OTP, or social sign-in friction.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link to={user ? '/dashboard' : '/register'}>
                <Button variant="gradient" size="lg" className="px-7">
                  {user ? 'Open Workspace' : 'Start Learning Free'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <a href="#features">
                <Button variant="outline" size="lg">
                  Explore Features
                </Button>
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                Username + Password only
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                Argon2id &amp; isolated workspaces
              </span>
              <span className="flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                Structured Gemini AI
              </span>
            </div>
          </motion.div>

          {/* Right Column: Live Visual Roadmap Specimen */}
          <motion.div
            className="lg:col-span-6"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
          >
            <div className="rounded-3xl border border-[#4F46E5]/50 bg-white p-4 shadow-elevated dark:border-indigo-500/45 dark:bg-[#0D1424] sm:p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200 dark:bg-slate-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200 dark:bg-slate-700" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200 dark:bg-slate-700" />
                  </div>
                  <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    systems-engineering.roadcode
                  </span>
                </div>
                <Badge variant="green" className="tabular-nums">
                  68% Mastered
                </Badge>
              </div>

              <div className="mt-4 rounded-2xl border border-indigo-500/35 roadcode-dot-canvas p-4 dark:border-indigo-500/35">
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    {
                      phase: 'P1',
                      title: 'Foundations',
                      topics: [
                        { name: 'Memory & Pointers', status: 'COMPLETED' },
                        { name: 'Processes & Threads', status: 'COMPLETED' },
                      ],
                    },
                    {
                      phase: 'P2',
                      title: 'Concurrency',
                      topics: [
                        { name: 'Mutexes & Atomics', status: 'COMPLETED' },
                        { name: 'Async Event Loops', status: 'IN_PROGRESS' },
                      ],
                    },
                    {
                      phase: 'P3',
                      title: 'Distributed',
                      topics: [
                        { name: 'Raft Consensus', status: 'IN_PROGRESS' },
                        { name: 'Replication Logs', status: 'NOT_STARTED' },
                      ],
                    },
                  ].map((col) => (
                    <div
                      key={col.phase}
                      className="rounded-xl border border-indigo-500/35 bg-white/95 p-3 shadow-2xs dark:border-indigo-500/35 dark:bg-[#0F172A]/95"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                          {col.phase}
                        </span>
                        <span className="truncate text-xs font-bold text-navy-900 dark:text-slate-100">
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
                                'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 shrink-0 rounded-full',
                                t.status === 'COMPLETED' && 'bg-emerald-500',
                                t.status === 'IN_PROGRESS' && 'bg-blue-600',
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

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/35 bg-white/90 px-3.5 py-2.5 text-xs dark:border-indigo-500/35 dark:bg-[#0F172A]/90">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold text-navy-900 dark:text-white">Next up:</strong>{' '}
                      45m deep-work on Async Event Loops
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    14.5h logged
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Product Introduction & How ROADCODE Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold text-navy-900 dark:text-white sm:text-4xl">
            How ROADCODE turns ambition into execution
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-300">
            A calm, high-clarity operating system built around how developers and self-learners
            actually master complex skills.
          </p>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Layers,
              accent: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
              title: 'Create or Generate a Roadmap',
              desc: 'Build a curriculum manually or prompt Zuno AI with your goal, current skill level, and daily hours. Review and edit every topic before saving.',
            },
            {
              icon: CalendarClock,
              accent: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
              title: 'Plan & Run Study Sessions',
              desc: 'Schedule topics into daily plans, log live or completed study sessions, keep technical notes, and save curated resources per topic.',
            },
            {
              icon: Target,
              accent: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
              title: 'Measure Mastery & Test Knowledge',
              desc: 'Watch completion percentages, streaks, and heatmaps update from real database records, and take Zuno AI quizzes to spot weak areas.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-indigo-500/35 bg-white p-7 shadow-soft dark:border-indigo-500/35 dark:bg-[#0D1424]"
              >
                <div className={cn('inline-flex h-10 w-10 items-center justify-center rounded-xl', item.accent)}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-navy-900 dark:text-slate-100">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Featured Machine Learning Roadmap & Interactive Visual Chart (No Login Required) */}
      {mlRoadmap && (
        <section id="ml-roadmap" className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Featured Public Track
              </span>
              <h2 className="mt-1 text-3xl font-bold text-navy-900 dark:text-white">
                Machine Learning Roadmap
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                Preview the complete Machine Learning curriculum and open its interactive
                visual chart right here—no account or login required.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant={showMlChart ? 'secondary' : 'gradient'}
                onClick={() => setShowMlChart((prev) => !prev)}
              >
                {showMlChart ? (
                  <>
                    <EyeOff className="h-4 w-4" />
                    Hide Visual Chart
                  </>
                ) : (
                  <>
                    <Eye className="h-4 w-4" />
                    Show Visual Chart
                  </>
                )}
              </Button>
              <Link to={`/roadmaps/public/${mlRoadmap.id}`}>
                <Button variant="outline">
                  <Maximize2 className="h-4 w-4" />
                  Full Page Chart
                </Button>
              </Link>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-[#4F46E5]/50 bg-white p-6 shadow-soft dark:border-indigo-500/45 dark:bg-[#0D1424]">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="flex items-start gap-4 max-w-2xl">
                <RoadmapSubjectIllustration
                  category={mlRoadmap.category}
                  title={mlRoadmap.title}
                  className="hidden sm:flex"
                />
                <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="blue">{mlRoadmap.category}</Badge>
                  <Badge variant="slate">
                    {DIFFICULTY_LABELS[mlRoadmap.difficulty] || mlRoadmap.difficulty}
                  </Badge>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {mlRoadmap.sectionCount || 0} phases · {mlRoadmap.progress.totalTopics} topics
                  </span>
                </div>
                <h3 className="mt-3 font-display text-2xl font-bold text-navy-900 dark:text-white">
                  {mlRoadmap.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {mlRoadmap.description}
                </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowMlChart((prev) => !prev)}
                >
                  {showMlChart ? 'Collapse Visual Chart' : 'Preview Visual Chart Free'}
                </Button>
                <Link to={user ? `/roadmaps/${mlRoadmap.id}` : '/register'}>
                  <Button variant="gradient">
                    <GitFork className="h-4 w-4" />
                    {user ? 'Open in Workspace' : 'Clone & Track Free'}
                  </Button>
                </Link>
              </div>
            </div>

            <div className="mt-5">
              <RoadmapMiniDiagram
                sections={mlRoadmap.sectionPreviews || []}
                totalTopics={mlRoadmap.progress.totalTopics}
              />
            </div>

            {showMlChart && (
              <div className="mt-6 border-t border-slate-200/80 pt-6 dark:border-slate-800">
                {mlDetailQuery.isLoading ? (
                  <Skeleton className="h-[460px] w-full rounded-2xl" />
                ) : mlDetailQuery.data ? (
                  <RoadmapVisualizer
                    roadmap={mlDetailQuery.data}
                    onStatusChange={() =>
                      user
                        ? toast({ title: 'Open this roadmap in your workspace to update progress' })
                        : promptGuestAuth('track topic status')
                    }
                    onToggleSubtopic={() =>
                      user
                        ? toast({ title: 'Open this roadmap in your workspace to check off subtopics' })
                        : promptGuestAuth('check off subtopics')
                    }
                    onSaveNotes={() =>
                      user
                        ? toast({ title: 'Open this roadmap in your workspace to save notes' })
                        : promptGuestAuth('save study notes')
                    }
                    onStudyTopic={() =>
                      user
                        ? toast({ title: 'Open this roadmap in your workspace to log study sessions' })
                        : promptGuestAuth('log study sessions')
                    }
                    onQuizTopic={() =>
                      user
                        ? toast({ title: 'Open this roadmap in your workspace to take AI quizzes' })
                        : promptGuestAuth('take AI quizzes')
                    }
                  />
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Unable to load the visual chart right now. Please try again.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Core Pillars */}
      <section id="features" className="border-y border-slate-100 bg-slate-50/70 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-2">
            {/* Roadmap Management */}
            <div className="rounded-2xl border border-indigo-500/35 bg-white p-8 shadow-soft dark:border-indigo-500/35">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-2xl font-bold text-navy-900">
                Hierarchical Roadmap Management
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Organize complex subjects into Roadmaps, Phases/Sections, Topics, and
                Subtopics with drag-and-drop ordering, rich notes, and attached resources.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                {[
                  'Drag-and-drop section & topic reordering with dnd-kit',
                  'Track status: Not Started, In Progress, Completed, On Hold',
                  'Dynamic completion percentage derived from real topics',
                  'Public roadmap exploration & one-click cloning',
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Zuno AI Capabilities */}
            <div id="zuno-ai" className="rounded-2xl border border-indigo-500/35 bg-white p-8 shadow-soft dark:border-indigo-500/35">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-2xl font-bold text-navy-900">
                Zuno AI Learning Intelligence
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Powered server-side by Gemini with strict Zod JSON validation—Zuno AI knows
                your roadmaps, pending topics, and study logs.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                {[
                  'Roadmap Generator with editable preview before saving',
                  'Roadmap Improver (expand, beginner-friendly, industry focus)',
                  'Progress Analyst grounded exclusively in your real metrics',
                  'Knowledge Tester quizzes (MCQ, True/False, Short Answer)',
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-violet-600" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Study Planning */}
            <div className="rounded-2xl border border-indigo-500/35 bg-white p-8 shadow-soft dark:border-indigo-500/35">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <CalendarClock className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-2xl font-bold text-navy-900">
                Dedicated Study Planner
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Turn long roadmaps into daily actionable sessions. Start and finish live
                study timers, capture session notes, and reschedule missed items cleanly.
              </p>
            </div>

            {/* Progress Analytics */}
            <div className="rounded-2xl border border-indigo-500/35 bg-white p-8 shadow-soft dark:border-indigo-500/35">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <BarChart3 className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-2xl font-bold text-navy-900">
                Real-Data Progress Analytics
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Interactive Recharts dashboards showing weekly and monthly study hours,
                topic completion trends, learning streaks, and a daily activity heatmap.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming Lite & Pro Plans */}
      <UpcomingPlansSection id="plans" />

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-navy-900">Frequently Asked Questions</h2>
        </div>

        <div className="mt-10 space-y-3">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-indigo-500/35 bg-white shadow-2xs dark:border-indigo-500/35"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-semibold text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-2xl dark:text-slate-100"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 px-6 py-4 text-sm leading-relaxed text-slate-600">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-3xl roadcode-gradient-bg p-10 text-center text-white shadow-elevated sm:p-14">
          <Target className="mx-auto h-10 w-10 text-white/90" />
          <h2 className="mt-4 font-display text-3xl font-bold text-white">
            Ready to build your learning operating system?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-blue-100 sm:text-base">
            Create an account in seconds with just a username and password—no email or
            phone number needed.
          </p>
          <div className="mt-7 flex justify-center gap-3">
            <Link to="/register">
              <Button className="!bg-white !text-navy-900 hover:!bg-blue-50" size="lg">
                Create Free Account
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-10 dark:border-slate-800 dark:bg-[#0B101D]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <RoadcodeLogo />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ROADCODE — Your journey. Your progress. Learn smarter. Build faster.
          </p>
          <div className="flex gap-5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Link to="/privacy" className="hover:text-navy-900 dark:hover:text-white">
              Privacy Notice (DPDP)
            </Link>
            <Link to="/login" className="hover:text-navy-900 dark:hover:text-white">
              Log in
            </Link>
            <Link to="/register" className="hover:text-navy-900 dark:hover:text-white">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
