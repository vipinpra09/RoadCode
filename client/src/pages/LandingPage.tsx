import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Brain,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ZunoLogo } from '../components/layout/ZunoLogo';
import type { RoadmapListItem } from '../components/roadmaps/RoadmapCard';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { useAuth } from '../hooks/useAuth';
import { apiRequest } from '../lib/api';
import { DIFFICULTY_LABELS, cn } from '../lib/utils';

const faqs = [
  {
    q: 'Why does ZUNO only ask for a username and password?',
    a: 'ZUNO is built for distraction-free, privacy-respecting learning. No email address, phone number, OTP, or social OAuth account is required to create roadmaps or track your study progress.',
  },
  {
    q: 'How can I recover my account without an email address?',
    a: 'During registration, ZUNO generates a one-time recovery code that you can copy or download. Only its cryptographic hash is stored on the server. If you lose both your password and recovery code, account recovery cannot be guaranteed.',
  },
  {
    q: 'Does Zuno AI overwrite my custom roadmaps?',
    a: 'Never. Whether you generate a new roadmap or ask Zuno AI to improve an existing one, ZUNO displays an editable structured preview first and only saves changes after you confirm.',
  },
  {
    q: 'How is roadmap progress calculated?',
    a: 'Progress is always computed dynamically from your actual topic statuses (Completed Topics / Total Topics × 100) rather than an arbitrary editable number.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const publicCatalogQuery = useQuery({
    queryKey: ['public-roadmaps-landing'],
    queryFn: () =>
      apiRequest<{ items: RoadmapListItem[] }>('/roadmaps/public?limit=24'),
  });

  const publicRoadmaps = publicCatalogQuery.data?.items || [];
  const categories = useMemo(
    () => Array.from(new Set(publicRoadmaps.map((r) => r.category))),
    [publicRoadmaps],
  );
  const visibleRoadmaps = useMemo(
    () =>
      selectedCategory === 'ALL'
        ? publicRoadmaps
        : publicRoadmaps.filter((r) => r.category === selectedCategory),
    [publicRoadmaps, selectedCategory],
  );

  return (
    <div className="min-h-screen bg-white text-navy-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/">
            <ZunoLogo />
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-navy-900">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-navy-900">
              How it works
            </a>
            <a href="#zuno-ai" className="hover:text-navy-900">
              Zuno AI
            </a>
            <a href="#faq" className="hover:text-navy-900">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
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

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-slate-50/80 via-white to-white py-20 sm:py-28">
        <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-72 max-w-3xl rounded-full bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-violet-500/10 blur-3xl" />
        <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/80 px-3.5 py-1 text-xs font-semibold text-blue-700">
              <Sparkles className="h-3.5 w-3.5" />
              Learn smarter. Build faster.
            </span>

            <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight text-navy-900 sm:text-6xl">
              ZUNO
              <span className="mt-2 block zuno-gradient-text">
                Your journey. Your progress.
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
              Turn your learning goals into structured roadmaps and measurable achievements
              with the power of AI. Plan daily study sessions, track every topic, and
              evaluate your mastery—without email or social sign-in friction.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <Link to={user ? '/dashboard' : '/register'}>
                <Button variant="gradient" size="lg" className="px-7">
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#features">
                <Button variant="outline" size="lg">
                  Explore Features
                </Button>
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-500">
              <span className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-blue-600" />
                Username + Password only
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-violet-600" />
                Argon2id &amp; isolated user workspaces
              </span>
              <span className="flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5 text-blue-600" />
                Structured Gemini AI roadmaps
              </span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Product Introduction & How ZUNO Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold text-navy-900 sm:text-4xl">
            How ZUNO turns ambition into execution
          </h2>
          <p className="mt-3 text-slate-600">
            A calm, high-clarity operating system built around how developers and self-learners
            actually master complex skills.
          </p>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {[
            {
              step: '01',
              title: 'Create or Generate a Roadmap',
              desc: 'Build a curriculum manually or prompt Zuno AI with your goal, current skill level, and daily hours. Review and edit every topic before saving.',
            },
            {
              step: '02',
              title: 'Plan & Run Study Sessions',
              desc: 'Schedule topics into daily plans, log live or completed study sessions, keep technical notes, and save curated resources per topic.',
            },
            {
              step: '03',
              title: 'Measure Mastery & Test Knowledge',
              desc: 'Watch completion percentages, streaks, and heatmaps update from real database records, and take Zuno AI quizzes to spot weak areas.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-200 bg-white p-7 shadow-soft"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 font-display text-sm font-bold text-blue-700">
                {item.step}
              </span>
              <h3 className="mt-5 text-lg font-bold text-navy-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Public Computer Science Roadmaps Catalog */}
      {publicRoadmaps.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                Curated Public Library
              </span>
              <h2 className="mt-1 text-3xl font-bold text-navy-900">
                Computer Science Roadmaps Ready to Clone
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-600">
                Explore {publicRoadmaps.length} structured Computer Science tracks with
                phases, topics, and curated resources—clone any into your workspace after
                creating an account.
              </p>
            </div>
            <Link to={user ? '/explore' : '/register'}>
              <Button variant="gradient">
                {user ? 'Open Explore Workspace' : 'Start Learning Free'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-semibold transition',
                selectedCategory === 'ALL'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
              )}
            >
              All ({publicRoadmaps.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold transition',
                  selectedCategory === cat
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleRoadmaps.map((rm) => {
              const sampleTopics = (rm.sectionPreviews || [])
                .flatMap((s) => s.topics)
                .slice(0, 3);
              return (
                <Link
                  key={rm.id}
                  to={user ? `/roadmaps/${rm.id}` : '/register'}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-soft transition hover:border-blue-300 hover:shadow-elevated"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="blue">{rm.category}</Badge>
                    <Badge variant="slate">
                      {DIFFICULTY_LABELS[rm.difficulty] || rm.difficulty}
                    </Badge>
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-navy-900 group-hover:text-blue-600">
                    {rm.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                    {rm.description}
                  </p>
                  {sampleTopics.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {sampleTopics.map((t) => (
                        <span
                          key={t.id}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {t.title}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-blue-600">
                    <span>
                      {rm.sectionCount || 0} phases · {rm.progress.totalTopics} topics
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {user ? 'View Map' : 'Clone Free'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Core Pillars */}
      <section id="features" className="border-y border-slate-100 bg-slate-50/70 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-2">
            {/* Roadmap Management */}
            <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-soft">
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
            <div id="zuno-ai" className="rounded-2xl border border-slate-200 bg-white p-8 shadow-soft">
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
            <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-soft">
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
            <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-soft">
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
                className="rounded-2xl border border-slate-200 bg-white shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-semibold text-navy-900"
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
        <div className="rounded-3xl zuno-gradient-bg p-10 text-center text-white shadow-elevated sm:p-14">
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
              <Button className="bg-white text-navy-900 hover:bg-blue-50" size="lg">
                Create Free Account
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <ZunoLogo />
          <p className="text-xs text-slate-500">
            ZUNO — Your journey. Your progress. Learn smarter. Build faster.
          </p>
          <div className="flex gap-5 text-xs font-medium text-slate-600">
            <Link to="/login" className="hover:text-navy-900">
              Log in
            </Link>
            <Link to="/register" className="hover:text-navy-900">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
