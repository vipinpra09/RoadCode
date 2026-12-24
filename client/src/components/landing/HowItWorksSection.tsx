import { CalendarClock, Layers, Target } from 'lucide-react';
import { cn } from '../../lib/utils';

const STEPS = [
  {
    step: '01',
    icon: Layers,
    accent: 'bg-blue-500/10 text-[var(--rc-primary)] border-blue-500/25',
    title: 'Create or Generate a Roadmap',
    desc: 'Build a curriculum manually or prompt Zuno AI with your goal and current skill level. Review and edit every topic before saving.',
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
      className="border-b border-slate-200/80 bg-[#F8FAFC] py-16 sm:py-24 dark:border-slate-800/80 dark:bg-black"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="how-it-works-heading"
            className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white"
          >
            How RoadCode turns ambition into execution
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-400">
            A calm, high-clarity workspace built around how developers and self-learners actually
            master complex skills.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="relative rounded-xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-7 dark:border-slate-800 dark:bg-[#0B0D12]"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={cn(
                      'inline-flex size-10 items-center justify-center rounded-lg border',
                      item.accent,
                    )}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-lg font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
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
