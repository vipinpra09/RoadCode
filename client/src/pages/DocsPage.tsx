import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Compass,
  FileSpreadsheet,
  GitFork,
  Layers,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Workflow,
  Youtube,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { cn } from '../lib/utils';

const DOC_SECTIONS = [
  { id: 'quick-start', label: '1. Quick Start & Account' },
  { id: 'create-roadmap', label: '2. Creating a Roadmap' },
  { id: 'manage-topics', label: '3. Phases, Topics & Notes' },
  { id: 'study-planner', label: '4. Study Planner & Timers' },
  { id: 'zuno-ai', label: '5. Using Zuno AI' },
  { id: 'analytics', label: '6. Progress & Analytics' },
  { id: 'youtube-learning', label: '7. Learn with YouTube' },
  { id: 'attachments', label: '8. Inline Roadmap Attachments' },
  { id: 'privacy-recovery', label: '9. Recovery & DPDP Privacy' },
] as const;

export function DocsPage() {
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');

  const normalizedQuery = query.trim().toLowerCase();

  const matches = useMemo(() => {
    const check = (text: string) =>
      !normalizedQuery || text.toLowerCase().includes(normalizedQuery);
    return {
      quickStart: check(
        'quick start account register login username password course department recovery code',
      ),
      createRoadmap: check(
        'create roadmap manual blank visual builder import ai generator clone explore',
      ),
      manageTopics: check('phases sections topics subtopics drag drop notes resources status'),
      studyPlanner: check('study planner daily sessions live timer reschedule notes youtube'),
      zunoAi: check('zuno ai gemini generator improver progress analyst knowledge tester quiz'),
      analytics: check('progress analytics dynamic completion heatmap streak hours'),
      youtube: check(
        'youtube video playlist embed nocookie search study time playback auto track',
      ),
      attachments: check('attachments pdf xlsx excel inline preview sheet viewer links'),
      privacyRecovery: check('privacy dpdp recovery code reset password settings'),
    };
  }, [normalizedQuery]);

  return (
    <div className="min-h-screen bg-[var(--rc-bg)] text-[var(--rc-text)]">
      <SeoHead
        title="Documentation — RoadCode Guides & Help"
        description="Learn how to create learning roadmaps, import DSA/CS curricula, download free DS & COA PDF notes, and use Zuno AI on RoadCode."
        canonicalPath="/docs"
      />
      {/* Top Docs Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--rc-border)] bg-[var(--rc-surface)]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
            >
              <RoadcodeLogo />
            </Link>
            <span className="hidden rounded-full border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--rc-primary)] sm:inline-flex">
              Docs
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 text-xs font-semibold text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-bg-secondary)] hover:text-[var(--rc-text)]"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[var(--rc-primary)]" aria-hidden="true" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            <Link to={user ? '/dashboard' : '/register'}>
              <Button variant="gradient" size="sm" className="h-9 rounded-[10px]">
                {user ? 'Open Workspace' : 'Get Started'}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:grid lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-14">
        {/* Sticky Sidebar TOC */}
        <aside className="mb-8 lg:col-span-3 lg:mb-0">
          <div className="lg:sticky lg:top-24">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--rc-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter docs..."
                aria-label="Filter documentation sections"
                className="h-10 w-full rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] pl-9 pr-3 text-sm text-[var(--rc-text)] placeholder:text-[var(--rc-text-muted)] focus:border-[var(--rc-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--rc-primary)]/20"
              />
            </div>

            <nav aria-label="Documentation sections" className="mt-5 space-y-1">
              {DOC_SECTIONS.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block rounded-xl px-3 py-2 text-xs font-semibold text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-bg-secondary)] hover:text-[var(--rc-text)] sm:text-sm"
                >
                  {sec.label}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        {/* Main Documentation Content */}
        <main className="space-y-10 lg:col-span-9">
          {/* Intro Banner */}
          <div className="rounded-3xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-soft sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-1 text-xs font-semibold text-[var(--rc-primary)]">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>RoadCode User Guide</span>
            </div>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[var(--rc-text)] sm:text-4xl">
              How to use RoadCode
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--rc-text-secondary)] sm:text-base">
              Everything you need to create structured learning roadmaps, organize topics, run
              study sessions, and use Zuno AI effectively.
            </p>
          </div>

          {/* 1. Quick Start */}
          {matches.quickStart && (
            <section
              id="quick-start"
              className="scroll-mt-24 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-2xs sm:p-8"
            >
              <h2 className="font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                1. Quick Start &amp; Account Setup
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                RoadCode uses privacy-first authentication—only a username and password are
                required (no email address, phone number, or OTP is collected). You can also
                optionally share your Course and Department during registration.
              </p>
              <ol className="mt-4 space-y-2.5 text-sm text-[var(--rc-text-secondary)]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-primary)]" />
                  <span>
                    Open{' '}
                    <Link to="/register" className="font-semibold text-[var(--rc-primary)] underline">
                      Register
                    </Link>{' '}
                    and choose a unique username and strong password.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-primary)]" />
                  <span>
                    <strong className="text-[var(--rc-text)]">Save your one-time recovery code:</strong>{' '}
                    Copy or download the recovery code shown right after registration—it is the
                    only way to reset a forgotten password.
                  </span>
                </li>
              </ol>
            </section>
          )}

          {/* 2. Creating a Roadmap */}
          {matches.createRoadmap && (
            <section
              id="create-roadmap"
              className="scroll-mt-24 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-2xs sm:p-8"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-[var(--rc-primary)]">
                  <Layers className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                  2. Creating a Roadmap (5 Ways)
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                RoadCode gives you five flexible ways to start a new learning roadmap depending on
                how you prefer to build:
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    icon: Layers,
                    title: 'A. Create Manually (/roadmaps)',
                    steps: [
                      'Go to My Roadmaps in the sidebar.',
                      'Click New Roadmap, enter a title, category, and difficulty.',
                      'Open the roadmap to add Phases/Sections, Topics, and Subtopics.',
                    ],
                  },
                  {
                    icon: Sparkles,
                    title: 'B. Generate with Zuno AI (/ai)',
                    steps: [
                      'Open Zuno AI and choose Roadmap Generator.',
                      'Enter your learning goal, current level, and daily study hours.',
                      'Review and edit the generated phases/topics in the preview, then click Save.',
                    ],
                  },
                  {
                    icon: Workflow,
                    title: 'C. Visual Roadmap Builder (/roadmaps/builder)',
                    steps: [
                      'Open Visual Builder from My Roadmaps.',
                      'Add nodes and connect learning dependencies on an interactive canvas.',
                      'Save directly as a trackable roadmap in your workspace.',
                    ],
                  },
                  {
                    icon: Upload,
                    title: 'D. Import Structured Roadmap (/roadmaps/import)',
                    steps: [
                      'Open Import Roadmap in the sidebar.',
                      'Paste or upload your structured outline/JSON.',
                      'Preview the parsed hierarchy and confirm import.',
                    ],
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-4"
                    >
                      <div className="flex items-center gap-2 font-display text-sm font-bold text-[var(--rc-text)]">
                        <Icon className="h-4 w-4 text-[var(--rc-primary)]" aria-hidden="true" />
                        <span>{card.title}</span>
                      </div>
                      <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[var(--rc-text-secondary)]">
                        {card.steps.map((s) => (
                          <li key={s}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-start gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg)] p-4 text-xs text-[var(--rc-text-secondary)]">
                <GitFork className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-primary)]" />
                <div>
                  <strong className="text-[var(--rc-text)]">
                    E. Clone a Public Roadmap (/explore):
                  </strong>{' '}
                  Browse curated public tracks (such as Machine Learning) on{' '}
                  <span className="font-mono">Explore Roadmaps</span> and clone any track into your
                  own workspace in one click.
                </div>
              </div>
            </section>
          )}

          {/* 3. Managing Phases, Topics & Notes */}
          {matches.manageTopics && (
            <section
              id="manage-topics"
              className="scroll-mt-24 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-2xs sm:p-8"
            >
              <h2 className="font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                3. Organizing Phases, Topics &amp; Resources
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                <li>
                  • <strong className="text-[var(--rc-text)]">Drag-and-Drop Reordering:</strong>{' '}
                  In the roadmap editor, drag sections or topics to reorder your curriculum as your
                  priorities evolve.
                </li>
                <li>
                  • <strong className="text-[var(--rc-text)]">Topic Statuses:</strong> Set each
                  topic to <span className="font-mono text-xs">Not Started</span>,{' '}
                  <span className="font-mono text-xs">In Progress</span>,{' '}
                  <span className="font-mono text-xs">Completed</span>, or{' '}
                  <span className="font-mono text-xs">On Hold</span>, and check off subtopics.
                </li>
                <li>
                  • <strong className="text-[var(--rc-text)]">Notes &amp; Resources:</strong> Attach
                  technical notes and curated links/files directly to any topic or view all saved
                  items in <span className="font-semibold">Resources</span>.
                </li>
              </ul>
            </section>
          )}

          {/* 4. Study Planner */}
          {matches.studyPlanner && (
            <section
              id="study-planner"
              className="scroll-mt-24 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-2xs sm:p-8"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/10 text-[var(--rc-cyan)]">
                  <CalendarClock className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                  4. Study Planner &amp; Live Sessions
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Open <span className="font-semibold text-[var(--rc-text)]">Study Planner</span>{' '}
                to turn roadmap topics into daily scheduled blocks. Start a live study timer from
                any planned item or topic, write session notes as you learn, and reschedule missed
                sessions cleanly. Watching videos in the built-in YouTube player also logs your
                active playback time automatically.
              </p>
            </section>
          )}

          {/* 5. Zuno AI */}
          {matches.zunoAi && (
            <section
              id="zuno-ai"
              className="scroll-mt-24 rounded-2xl border border-violet-500/30 bg-[#080D1A] p-6 text-slate-100 shadow-soft sm:p-8"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#8B5CF6]/20 text-violet-300">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                  5. Using Zuno AI
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Zuno AI runs server-side using Gemini with strict schema validation and never
                overwrites your roadmaps without your confirmation.
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  {
                    name: 'Roadmap Generator',
                    desc: 'Generates a phased curriculum with an editable preview before saving.',
                  },
                  {
                    name: 'Roadmap Improver',
                    desc: 'Expand depth, make beginner-friendly, or add industry focus to an existing roadmap.',
                  },
                  {
                    name: 'Progress Analyst',
                    desc: 'Reviews your real completion rate, pending topics, and study logs.',
                  },
                  {
                    name: 'Knowledge Tester',
                    desc: 'Creates MCQ, True/False, and Short Answer quizzes for any topic.',
                  },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="rounded-xl border border-[#263449] bg-[#111827] p-4 text-xs"
                  >
                    <div className="font-semibold text-violet-300">{item.name}</div>
                    <p className="mt-1 leading-relaxed text-slate-400">{item.desc}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 6. Progress & Analytics */}
          {matches.analytics && (
            <section
              id="analytics"
              className="scroll-mt-24 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-2xs sm:p-8"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                  6. Progress Calculation &amp; Analytics
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Roadmap completion is always computed dynamically from your actual topic statuses (
                <span className="font-mono text-xs text-[var(--rc-text)]">
                  Completed Topics / Total Topics × 100
                </span>
                ). Visit <span className="font-semibold text-[var(--rc-text)]">Progress Analytics</span>{' '}
                to inspect weekly/monthly study hours, learning streaks, and your daily activity
                heatmap.
              </p>
            </section>
          )}

          {/* 7. Learn with YouTube */}
          {matches.youtube && (
            <section
              id="youtube-learning"
              className="scroll-mt-24 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-2xs sm:p-8"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
                  <Youtube className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                  7. Learn with YouTube &amp; Auto Study Time
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Every roadmap includes a built-in{' '}
                <strong className="text-[var(--rc-text)]">Learn with YouTube</strong> section at
                the bottom (also accessible via the <strong className="text-[var(--rc-text)]">Videos</strong>{' '}
                button). It works without any Google API keys or external tracking.
              </p>
              <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                <li>
                  • <strong className="text-[var(--rc-text)]">Search Tutorials:</strong> Type any
                  topic (or click a topic chip) to open an official YouTube search in a new tab.
                </li>
                <li>
                  • <strong className="text-[var(--rc-text)]">Lazy Privacy-Enhanced Player:</strong>{' '}
                  Paste any YouTube video or playlist link (<span className="font-mono text-xs">watch?v=</span>,{' '}
                  <span className="font-mono text-xs">youtu.be</span>, Shorts, Live, or playlists).
                  The <span className="font-mono text-xs">youtube-nocookie.com</span> iframe loads
                  only when you click <strong className="text-[var(--rc-text)]">Load Player</strong>,
                  with a <strong className="text-[var(--rc-text)]">Watch on YouTube</strong> fallback.
                </li>
                <li>
                  • <strong className="text-[var(--rc-text)]">Automatic Study Time Tracking:</strong>{' '}
                  Active playback time is counted while the video plays, pauses when you pause,
                  and auto-syncs every 60 seconds (or on exit for ≥ 30 seconds) directly to your
                  Study Time—and optionally toward a specific roadmap topic.
                </li>
              </ul>
            </section>
          )}

          {/* 8. Inline Roadmap Attachments */}
          {matches.attachments && (
            <section
              id="attachments"
              className="scroll-mt-24 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-2xs sm:p-8"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                  8. Inline Roadmap Attachments
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Roadmap owners can attach PDF and Excel (<span className="font-mono text-xs">.xlsx</span>)
                study files for seamless side-by-side preview right inside the roadmap view.
                Attachments are view-only directly in the app (no download buttons cluttering the
                viewer). Clicking any YouTube link inside an attached sheet, topic node, or
                resource opens and plays it straight inside the built-in YouTube player.
              </p>
            </section>
          )}

          {/* 9. Recovery & Privacy */}
          {matches.privacyRecovery && (
            <section
              id="privacy-recovery"
              className="scroll-mt-24 rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-6 shadow-2xs sm:p-8"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-[var(--rc-primary)]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                  9. Account Recovery &amp; DPDP Privacy
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Use your saved one-time recovery code on the{' '}
                <Link to="/login" className="font-semibold text-[var(--rc-primary)] underline">
                  Login page
                </Link>{' '}
                if you ever forget your password. For data minimization disclosures and DPDP Act
                2023 rights, see our{' '}
                <Link to="/privacy" className="font-semibold text-[var(--rc-primary)] underline">
                  Privacy Notice (DPDP)
                </Link>
                . For any support or issues, contact{' '}
                <a
                  href="mailto:roadcode.support@gmail.com"
                  className="font-semibold text-[var(--rc-primary)] underline"
                >
                  roadcode.support@gmail.com
                </a>
                .
              </p>
            </section>
          )}

          {!Object.values(matches).some(Boolean) && (
            <div className="rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-8 text-center">
              <Compass className="mx-auto h-8 w-8 text-[var(--rc-text-muted)]" />
              <p className="mt-3 text-sm text-[var(--rc-text-secondary)]">
                No documentation sections match &ldquo;{query}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className={cn(
                  'mt-3 text-xs font-semibold text-[var(--rc-primary)] underline',
                )}
              >
                Clear filter
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
