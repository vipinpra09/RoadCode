import * as React from 'react';
import { cn } from '../../lib/utils';

type BadgeVariant =
  | 'default'
  | 'blue'
  | 'violet'
  | 'green'
  | 'amber'
  | 'red'
  | 'slate';

const styles: Record<BadgeVariant, string> = {
  default: 'bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)] border-[var(--rc-border)]',
  blue: 'bg-[var(--rc-wash)] text-[var(--rc-primary)] border-[var(--rc-border)]',
  violet: 'bg-[var(--rc-wash)] text-[var(--rc-primary)] border-[var(--rc-border)]',
  green: 'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)] border-[var(--rc-success-border)]',
  amber: 'bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)] border-[var(--rc-warning-border)]',
  red: 'bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)] border-[var(--rc-danger-border)]',
  slate: 'bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)] border-[var(--rc-border)]',
};

export function Badge({
  variant = 'default',
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}

export function statusBadgeVariant(status: string): BadgeVariant {
  switch (status) {
    case 'COMPLETED':
      return 'green';
    case 'IN_PROGRESS':
    case 'ACTIVE':
      return 'blue';
    case 'ON_HOLD':
    case 'PAUSED':
      return 'amber';
    default:
      return 'slate';
  }
}
