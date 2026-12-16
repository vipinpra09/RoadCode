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
      ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
      : tone === 'emerald'
        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
        : tone === 'amber'
          ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400'
          : tone === 'red'
            ? 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400'
            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

  return (
    <Card className="border-slate-200/90 bg-white shadow-2xs dark:border-slate-800 dark:bg-[#0F172A]">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {label}
            </p>
            <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
              {value}
            </p>
            {sublabel && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sublabel}</p>
            )}
          </div>
          {Icon && (
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconTone}`}>
              <Icon className="h-4.5 w-4.5" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
