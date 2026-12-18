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
          : 'bg-[#F8FAFC] py-16 sm:py-24 lg:py-28 dark:bg-[#0B1120]',
        className,
      )}
    >
      <div className={cn(compact ? '' : 'mx-auto max-w-5xl px-4 sm:px-6 lg:px-8')}>
        <div className={cn(compact ? 'text-left' : 'mx-auto max-w-2xl text-center')}>
          <Badge variant="blue" className="gap-1.5 font-mono uppercase">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Upcoming Plans
          </Badge>
          <h2
            id={`${id}-heading`}
            className="mt-3 font-condensed text-4xl font-extrabold uppercase tracking-[0.01em] text-[#081C3A] sm:text-5xl dark:text-white"
          >
            Planned Lite &amp; Pro Tiers
          </h2>
          <p className="mt-3 font-mono text-[14px] leading-relaxed text-[#334155] sm:text-[15px] dark:text-slate-300">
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
                  'relative flex flex-col justify-between rounded-2xl border bg-[var(--rc-surface)] p-7 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated sm:p-8',
                  isPro
                    ? 'border-[var(--rc-ai)]/55'
                    : 'border-[var(--rc-border)]',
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
                            ? 'bg-violet-500/10 text-[var(--rc-ai)]'
                            : 'bg-blue-500/10 text-[var(--rc-primary)]',
                        )}
                      >
                        <PlanIcon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3
                          id={`plan-${plan.id}-title`}
                          className="font-display text-xl font-bold text-[var(--rc-text)]"
                        >
                          {plan.name}
                        </h3>
                        <p className="text-xs font-medium text-[var(--rc-text-muted)]">
                          {plan.audience}
                        </p>
                      </div>
                    </div>

                    <Badge variant="amber" className="shrink-0 font-semibold tracking-wide">
                      {plan.statusLabel}
                    </Badge>
                  </div>

                  {/* Prominent Price */}
                  <div className="mt-6 flex items-baseline gap-1.5 border-b border-[var(--rc-border)] pb-6">
                    <span className="font-display text-4xl font-extrabold tracking-tight text-[var(--rc-text)] tabular-nums">
                      ₹{plan.priceInr}
                    </span>
                    <span className="text-sm font-medium text-[var(--rc-text-muted)]">
                      /{plan.billingCycle}
                    </span>
                  </div>

                  <p className="mt-5 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                    {plan.summary}
                  </p>

                  {/* Feature list */}
                  <ul className="mt-5 space-y-2.5 text-sm text-[var(--rc-text-secondary)]">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <CheckCircle2
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            isPro
                              ? 'text-[var(--rc-ai)]'
                              : 'text-[var(--rc-primary)]',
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
                    className="w-full cursor-not-allowed rounded-[10px] opacity-75"
                  >
                    {plan.ctaLabel}
                  </Button>
                  <p className="mt-2.5 text-center text-xs text-[var(--rc-text-muted)]">
                    Informational preview only — not available for purchase yet.
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
