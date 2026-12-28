import type { LucideIcon } from 'lucide-react';
import React from 'react';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--rc-border)] bg-[var(--rc-surface)] px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--rc-wash)] text-[var(--rc-primary)]">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 font-display text-base font-bold text-[var(--rc-text)]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--rc-text-secondary)]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
