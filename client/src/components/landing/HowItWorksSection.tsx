import { CalendarClock, Layers, Target } from 'lucide-react';
import { cn } from '../../lib/utils';

const STEPS = [
  {
    step: '01',
    icon: Layers,
    accent: 'bg-blue-500/10 text-[var(--rc-primary)] border-blue-500/25',
    title: 'Create or Generate a Roadmap',
    desc: 'Build a curriculum manually or prompt Zuno AI with your goal, current skill level, and daily hours. Review and edit every topic before saving.',
  },
  {
    step: '02',
    icon: CalendarClock,
    accent: 'bg-violet-500/10 text-[var(--rc-ai)] border-violet-500/25',
    title: 'Plan and Run Study Sessions',
    desc: 'Schedule topics into daily plans, log live or completed study sessions, keep technical notes, and save curated resources per topic.',
  },
  {
    step: '03',
    icon: Target,
    accent: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
    title: 'Measure Progress and Test Knowledge',
    desc: 'Watch completion percentages, streaks, and heatmaps update from real database records, and take Zuno AI quizzes to spot weak areas.',
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="border-b border-slate-200/80 bg-[#F8FAFC] py-16 sm:py-24 lg:py-28 dark:border-slate-800/80 dark:bg-[#0B1120]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#2563EB] dark:text-blue-400">
            Workflow
          </span>
          <h2
            id="how-it-works-heading"
            className="mt-2.5 font-condensed text-4xl font-extrabold uppercase tracking-[0.01em] text-[#081C3A] sm:text-5xl dark:text-white"
          >
            How RoadCode turns ambition into execution
          </h2>
          <p className="mt-3 font-mono text-[14px] leading-relaxed text-[#334155] sm:text-[15px] dark:text-slate-300">
            A calm, high-clarity operating system built around how developers and self-learners
            actually master complex skills.
          </p>
        </div>

        <div className="relative mt-14 grid gap-6 md:grid-cols-3">
          {/* Desktop connector line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[16%] right-[16%] top-12 hidden h-px bg-gradient-to-r from-blue-500/40 via-violet-500/40 to-emerald-500/40 md:block"
          />

          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="relative rounded-2xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={cn(
                      'inline-flex h-11 w-11 items-center justify-center rounded-xl border',
                      item.accent,
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-xs font-bold tracking-widest text-[var(--rc-text-muted)]">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-6 font-display text-lg font-bold text-[var(--rc-text)] sm:text-xl">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
