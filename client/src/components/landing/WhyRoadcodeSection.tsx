import { CheckCircle2, FileSpreadsheet, StickyNote } from 'lucide-react';

const DIMENSIONS = [
  {
    dimension: 'Structured learning hierarchy',
    roadcode: 'Roadmaps → Phases → Topics → Subtopics with drag-and-drop, notes, and resources',
    generic: 'Flat folders, nested pages, or manual spreadsheet rows',
  },
  {
    dimension: 'Integrated study planning',
    roadcode: 'Topics link directly to scheduled daily sessions, live timers, and session logs',
    generic: 'Separate calendar app or manual time tracking',
  },
  {
    dimension: 'Learning progress analytics',
    roadcode: 'Dynamic completion (Completed / Total × 100), streaks, and activity heatmaps',
    generic: 'Manual progress bars or formulas that drift out of sync',
  },
  {
    dimension: 'AI-assisted roadmap generation',
    roadcode: 'Server-side Gemini generates editable previews grounded in your workspace',
    generic: 'Copy-pasting chat responses across separate tabs',
  },
  {
    dimension: 'Knowledge testing',
    roadcode: 'Built-in MCQ, True/False, and Short Answer topic quizzes via Zuno AI',
    generic: 'Requires switching to external quiz tools',
  },
] as const;

export function WhyRoadcodeSection() {
  return (
    <section
      aria-labelledby="why-roadcode-heading"
      className="border-b border-slate-200/80 bg-white py-16 sm:py-24 lg:py-28 dark:border-slate-800/80 dark:bg-[#080D1A]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#2563EB] dark:text-blue-400">
            Why a Dedicated Learning OS
          </span>
          <h2
            id="why-roadcode-heading"
            className="mt-2.5 font-condensed text-4xl font-extrabold uppercase tracking-[0.01em] text-[#081C3A] sm:text-5xl dark:text-white"
          >
            Built for technical mastery, not scattered notes
          </h2>
          <p className="mt-3 font-mono text-[14px] leading-relaxed text-[#334155] sm:text-[15px] dark:text-slate-300">
            General note apps and spreadsheets are flexible, but technical learning benefits from
            a workspace where your curriculum, study timer, analytics, and AI stay connected.
          </p>
        </div>

        <div className="mt-12 overflow-hidden rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-soft">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)]">
                  <th className="px-6 py-4 font-display text-xs font-bold uppercase tracking-wider text-[var(--rc-text-muted)]">
                    Dimension
                  </th>
                  <th className="px-6 py-4 font-display text-sm font-bold text-[var(--rc-primary)]">
                    RoadCode Learning OS
                  </th>
                  <th className="px-6 py-4 font-display text-xs font-semibold uppercase tracking-wider text-[var(--rc-text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                      <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                      Disconnected Notes &amp; Sheets
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rc-border)]">
                {DIMENSIONS.map((row) => (
                  <tr
                    key={row.dimension}
                    className="transition-colors hover:bg-[var(--rc-bg-secondary)]/60"
                  >
                    <td className="px-6 py-4 font-semibold text-[var(--rc-text)]">
                      {row.dimension}
                    </td>
                    <td className="px-6 py-4 text-[var(--rc-text)]">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rc-primary)]"
                          aria-hidden="true"
                        />
                        <span>{row.roadcode}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-[var(--rc-text-secondary)]">{row.generic}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
