import {
  ArrowRight,
  Briefcase,
  Building2,
  FileSpreadsheet,
  Gamepad2,
  Share2,
  Sparkles,
  Trees,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

const NEW_FEATURES = [
  {
    badge: '3D Open World',
    title: 'Roadcode Garden 2.0',
    description:
      'Take a study break in a living 3D fantasy sanctuary with Zuno the pet panda — featuring 10 seamless regions, chunk streaming, wildlife (deer, cows, lions & journal), caves, puzzles, parkour, customization, and a fast-travel world map.',
    to: '/garden',
    cta: 'Explore Garden',
    icon: Trees,
    accent: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
    badgeClass:
      'bg-emerald-50 text-emerald-700 ring-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  },
  {
    badge: '3D WebGL Game',
    title: 'Bamboo Run 3D',
    description:
      'Recharge between study blocks with our real-time Three.js endless runner featuring 5 distinct biomes, 13 obstacles, power-ups, bamboo arches, lanterns, and high-score tracking.',
    to: '/bamboo-run',
    cta: 'Play Bamboo Run',
    icon: Gamepad2,
    accent: 'bg-lime-500/10 text-lime-700 dark:text-lime-400 border-lime-500/25',
    badgeClass:
      'bg-lime-50 text-lime-700 ring-lime-200/80 dark:bg-lime-500/15 dark:text-lime-300 dark:ring-lime-500/30',
  },
  {
    badge: 'Interview Prep',
    title: 'Company Packs (Top 50 Tech)',
    description:
      'Download curated company-wise interview question PDF packs across Big Tech, SaaS, Fintech, Mobility, and Indian Unicorns — filtered by role, timeframe, and difficulty.',
    to: '/company-packs',
    cta: 'Browse Company Packs',
    icon: Building2,
    accent: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25',
    badgeClass:
      'bg-blue-50 text-blue-700 ring-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30',
  },
  {
    badge: 'PDF & .xlsx',
    title: 'Study Material & Excel Sheets',
    description:
      'Free handwritten CS PDFs and Excel (.xlsx) tracker sheets sorted by most downloaded — including Striver A2Z, Striver SDE, NeetCode 150, Blind 75, Grind 75, and Love Babbar 450.',
    to: '/study-material/sheets',
    cta: 'Open Study Material',
    icon: FileSpreadsheet,
    accent: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
    badgeClass:
      'bg-amber-50 text-amber-700 ring-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  },
  {
    badge: 'Live Feed',
    title: 'Latest Tech Jobs',
    description:
      'Stay close to opportunities with a live aggregated feed of recently released software engineering, frontend, backend, AI/ML, DevOps, and remote tech jobs with direct apply links.',
    to: '/jobs',
    cta: 'View Open Roles',
    icon: Briefcase,
    accent: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/25',
    badgeClass:
      'bg-cyan-50 text-cyan-700 ring-cyan-200/80 dark:bg-cyan-500/15 dark:text-cyan-300 dark:ring-cyan-500/30',
  },
  {
    badge: 'Community',
    title: 'Feedback, Sync & Share Cards',
    description:
      'Like and bookmark public roadmaps, share perceived difficulty and study hours, pull upstream curriculum updates with one click, and export shareable progress cards with SVG badges.',
    to: '/explore',
    cta: 'Explore Community',
    icon: Share2,
    accent: 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/25',
    badgeClass:
      'bg-violet-50 text-violet-700 ring-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30',
  },
] as const;

const ALSO_NEW = [
  'Interactive Panda Companion & Bamboo Jungle Strip',
  'True-Black AMOLED / Bamboo Neutral Dark Mode',
  'Off-DB UploadThing Attachments',
  'Edge Caching & Security Hardening',
] as const;

export function WhatsNewSection() {
  return (
    <section
      id="whats-new"
      aria-labelledby="whats-new-heading"
      className="border-b border-slate-200/80 bg-[#F8FAFC] py-16 sm:py-24 dark:border-slate-800/80 dark:bg-black"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>What&apos;s New in v2.0</span>
            </div>
            <h2
              id="whats-new-heading"
              className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white"
            >
              From roadmaps to an entire CS learning world
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-400">
              RoadCode just shipped company-wise interview packs, live tech jobs, Excel DSA sheets,
              community sync &amp; share cards, and two built-in 3D study-break worlds.
            </p>
          </div>
          <Link
            to="/explore"
            className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-blue-600 transition-colors hover:text-blue-700 dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            <span>Browse everything</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {NEW_FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-[#0B0D12] dark:hover:border-emerald-500/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className={cn(
                        'inline-flex size-10 items-center justify-center rounded-xl border',
                        item.accent,
                      )}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                        item.badgeClass,
                      )}
                    >
                      {item.badge}
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.description}
                  </p>
                </div>

                <Link
                  to={item.to}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 transition-colors group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-emerald-400"
                >
                  <span>{item.cta}</span>
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </article>
            );
          })}
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-6 dark:border-slate-800/80">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Also new:
          </span>
          {ALSO_NEW.map((label) => (
            <span
              key={label}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-[#0B0D12] dark:text-slate-300"
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
