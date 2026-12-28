import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '../ui/card';

export function AdminStatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'blue' | 'emerald' | 'amber' | 'red';
}) {
  const iconTone =
    tone === 'blue'
      ? 'bg-[var(--rc-wash)] text-[var(--rc-primary)]'
      : tone === 'emerald'
        ? 'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
        : tone === 'amber'
          ? 'bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]'
          : tone === 'red'
            ? 'bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)]'
            : 'bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)]';

  return (
    <Card className="border-[var(--rc-border)] bg-[var(--rc-surface)] shadow-[var(--rc-shadow)]">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--rc-text-secondary)]">
              {label}
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[var(--rc-text)]">
              {value}
            </p>
            {sublabel && (
              <p className="mt-1 text-xs text-[var(--rc-text-secondary)]">{sublabel}</p>
            )}
          </div>
          {Icon && (
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconTone}`}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
