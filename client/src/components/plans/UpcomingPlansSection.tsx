import { CheckCircle2, Clock, Layers, Sparkles } from 'lucide-react';
import { UPCOMING_PLANS, UPCOMING_PLANS_NOTICE } from '../../config/plans';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

export function UpcomingPlansSection({
  id = 'plans',
  className,
  compact = false,
}: {
  id?: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className={cn(
        compact
          ? 'space-y-6'
          : 'mx-auto max-w-5xl px-4 py-20 sm:px-6 lg:px-8',
        className,
      )}
    >
      <div className={cn(compact ? 'text-left' : 'mx-auto max-w-2xl text-center')}>
        <Badge variant="violet" className="gap-1.5">
          <Clock className="h-3 w-3" aria-hidden="true" />
          Upcoming Plans
        </Badge>
        <h2
          id={`${id}-heading`}
          className="mt-3 font-display text-3xl font-bold tracking-tight text-navy-900 dark:text-white sm:text-4xl"
        >
          Planned Lite &amp; Pro Tiers
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
          {UPCOMING_PLANS_NOTICE}
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
        {UPCOMING_PLANS.map((plan) => {
          const isPro = plan.highlighted;
          const PlanIcon = isPro ? Sparkles : Layers;

          return (
            <article
              key={plan.id}
              aria-labelledby={`plan-${plan.id}-title`}
              className={cn(
                'relative flex flex-col justify-between rounded-2xl border bg-white p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated dark:bg-[#0D1424] sm:p-8',
                isPro
                  ? 'border-[#4F46E5]/55 dark:border-indigo-500/50'
                  : 'border-indigo-500/35 dark:border-indigo-500/35',
              )}
            >
              <div>
                {/* Header: Icon + Name + COMING SOON badge */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        'flex h-10 w-10 items-center justify-center rounded-xl',
                        isPro
                          ? 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300'
                          : 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
                      )}
                    >
                      <PlanIcon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3
                        id={`plan-${plan.id}-title`}
                        className="font-display text-xl font-bold text-navy-900 dark:text-white"
                      >
                        {plan.name}
                      </h3>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {plan.audience}
                      </p>
                    </div>
                  </div>

                  <Badge variant="amber" className="shrink-0 font-semibold tracking-wide">
                    {plan.statusLabel}
                  </Badge>
                </div>

                {/* Prominent Price */}
                <div className="mt-6 flex items-baseline gap-1.5 border-b border-slate-100 pb-6 dark:border-slate-800">
                  <span className="font-display text-4xl font-extrabold tracking-tight text-navy-900 tabular-nums dark:text-white">
                    ₹{plan.priceInr}
                  </span>
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    /{plan.billingCycle}
                  </span>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {plan.summary}
                </p>

                {/* Feature list */}
                <ul className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0',
                          isPro
                            ? 'text-violet-600 dark:text-violet-400'
                            : 'text-blue-600 dark:text-blue-400',
                        )}
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Non-interactive Coming Soon action */}
              <div className="mt-8 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled
                  aria-disabled="true"
                  className="w-full cursor-not-allowed opacity-75"
                >
                  {plan.ctaLabel}
                </Button>
                <p className="mt-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
                  Informational preview only — not available for purchase yet.
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
