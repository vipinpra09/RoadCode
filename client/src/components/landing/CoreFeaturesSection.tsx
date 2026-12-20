import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { cn } from '../../lib/utils';

export function CoreFeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="border-b border-slate-200/80 bg-white py-16 sm:py-24 lg:py-28 dark:border-slate-800/80 dark:bg-[#080D1A]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#2563EB] dark:text-blue-400">
            Core Capabilities
          </span>
          <h2
            id="features-heading"
            className="mt-2.5 font-condensed text-4xl font-extrabold uppercase tracking-[0.01em] text-[#081C3A] sm:text-5xl dark:text-white"
          >
            Built for structured technical mastery
          </h2>
          <p className="mt-3 font-mono text-[14px] leading-relaxed text-[#334155] sm:text-[15px] dark:text-slate-300">
            Every pillar of RoadCode is engineered to keep your curriculum, sessions, and metrics
            tightly connected.
          </p>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          {/* Feature 1: Hierarchical Roadmap Management */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/10 text-[var(--rc-primary)]">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                Hierarchical Roadmap Management
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Organize complex subjects into Roadmaps, Phases/Sections, Topics, and Subtopics
                with drag-and-drop ordering, rich notes, and attached learning resources.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[var(--rc-text-secondary)]">
                {[
                  'Drag-and-drop section & topic reordering with dnd-kit',
                  'Track status: Not Started, In Progress, Completed, On Hold',
                  'Dynamic completion percentage derived from real topics',
                  'Public roadmap exploration & one-click cloning',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-primary)]"
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Hierarchical Node Preview */}
            <div className="mt-6 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 font-mono text-[11px]">
              <div className="flex items-center justify-between text-[var(--rc-text)]">
                <span className="font-semibold">Phase 02 · Distributed Systems</span>
                <span className="text-emerald-600 dark:text-emerald-400">2/3 done</span>
              </div>
              <div className="mt-2.5 space-y-1.5 border-l-2 border-[var(--rc-primary)]/40 pl-3">
                <div className="flex items-center justify-between rounded-md bg-[var(--rc-surface)] px-2.5 py-1.5 text-[var(--rc-text)]">
                  <span>├─ Consensus &amp; Raft</span>
                  <span className="text-emerald-600 dark:text-emerald-400">Completed</span>
                </div>
                <div className="flex items-center justify-between rounded-md bg-[var(--rc-surface)] px-2.5 py-1.5 text-[var(--rc-text)]">
                  <span>└─ Vector Clocks + Notes (3)</span>
                  <span className="text-[var(--rc-primary)]">In Progress</span>
                </div>
              </div>
            </div>
          </article>

          {/* Feature 2: Zuno AI Learning Intelligence */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--rc-ai)]">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                Zuno AI Learning Intelligence
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Powered server-side by Gemini with strict Zod JSON validation—Zuno AI knows your
                roadmaps, pending topics, and study logs.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[var(--rc-text-secondary)]">
                {[
                  'Roadmap Generator with editable preview before saving',
                  'Roadmap Improver (expand, beginner-friendly, industry focus)',
                  'Progress Analyst grounded exclusively in your real metrics',
                  'Knowledge Tester quizzes (MCQ, True/False, Short Answer)',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-ai)]"
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Violet AI Assistant Preview */}
            <div className="mt-6 rounded-xl border border-violet-500/30 bg-[#0D1424] p-3.5 text-xs text-slate-200">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-violet-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Zuno AI · Progress Analyst
                </span>
                <span className="font-mono text-[10px] text-slate-400">Gemini</span>
              </div>
              <p className="mt-2 leading-relaxed text-slate-300">
                &ldquo;You logged 4.2h on Concurrency this week. Complete{' '}
                <span className="font-mono text-violet-300">Async Event Loops</span> next before
                starting Phase 3.&rdquo;
              </p>
            </div>
          </article>

          {/* Feature 3: Dedicated Study Planner */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-[var(--rc-cyan)]">
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                Dedicated Study Planner
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Turn long roadmaps into daily actionable sessions. Start and finish live study
                timers, capture session notes, and reschedule missed items cleanly.
              </p>
            </div>

            {/* Calendar & Timer Preview */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 text-xs">
              <div>
                <div className="font-semibold text-[var(--rc-text)]">
                  Scheduled · Today 18:30
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--rc-text-muted)]">
                  45m target · Reschedules missed items in 1 click
                </div>
              </div>
              <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-[var(--rc-cyan)]">
                28:14
              </div>
            </div>
          </article>

          {/* Feature 4: Real-Data Progress Analytics */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                Real-Data Progress Analytics
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Interactive Recharts dashboards showing weekly and monthly study hours, topic
                completion trends, learning streaks, and a daily activity heatmap.
              </p>
            </div>

            {/* Analytics Bars & Streak Preview */}
            <div className="mt-6 flex items-end justify-between gap-4 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5">
              <div>
                <div className="text-[11px] font-medium text-[var(--rc-text-muted)]">
                  Active Streak
                </div>
                <div className="mt-0.5 font-display text-xl font-extrabold tabular-nums text-[var(--rc-text)]">
                  12 days
                </div>
              </div>
              <div className="flex h-10 flex-1 items-end justify-end gap-1.5" aria-hidden="true">
                {[35, 55, 45, 80, 65, 95, 75].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className={cn(
                      'w-3 rounded-t',
                      i === 5
                        ? 'bg-[var(--rc-primary)]'
                        : 'bg-blue-500/35 dark:bg-blue-400/40',
                    )}
                  />
                ))}
              </div>
            </div>
          </article>

          {/* Feature 5: Learn with YouTube & Auto Study Time */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10 text-red-600 dark:text-red-400">
                <Youtube className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                Learn with YouTube &amp; Auto Study Time
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                Every roadmap includes a built-in, privacy-enhanced YouTube player. Search
                official tutorials, paste any video or playlist link, and watch on demand via{' '}
                <span className="font-mono text-xs">youtube-nocookie.com</span>.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[var(--rc-text-secondary)]">
                {[
                  'Lazy-loaded player — nothing fetched until you press play',
                  'Automatically counts active playback time into Study Time',
                  'Credit watch time directly to any topic in your roadmap',
                  'Zero YouTube API keys, scraping, or tracking overhead',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 text-xs">
              <div>
                <div className="font-semibold text-[var(--rc-text)]">
                  Built-in Player · youtube-nocookie.com
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--rc-text-muted)]">
                  Auto-syncs watch time every 60s while playing
                </div>
              </div>
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Counting 12:40
              </div>
            </div>
          </article>

          {/* Feature 6: Inline Attachments & Instant Updates */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated sm:p-8">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-5 font-display text-xl font-bold text-[var(--rc-text)] sm:text-2xl">
                Inline Roadmap Attachments &amp; Fast Updates
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                View attached PDFs and Excel (.xlsx) study sheets right beside your roadmap
                without leaving the page—and check off tasks instantaneously with optimistic UI
                updates.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-[var(--rc-text-secondary)]">
                {[
                  'Side-by-side inline preview for PDF & Excel (.xlsx) files',
                  'Clickable YouTube links inside sheets & nodes open in-app',
                  'Instant optimistic task, subtopic & agenda toggles',
                  'Privacy-first signup (optional Course & Department fields)',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3.5 text-xs">
              <div>
                <div className="font-semibold text-[var(--rc-text)]">
                  Striver-A2Z-Sheet.xlsx · Inline View
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--rc-text-muted)]">
                  YouTube links launch directly in your roadmap player
                </div>
              </div>
              <span className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase text-[var(--rc-text-muted)]">
                View Only
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
