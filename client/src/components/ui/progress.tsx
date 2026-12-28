import { cn } from '../../lib/utils';

export function Progress({
  value,
  className,
  label,
}: {
  value: number;
  className?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        'h-2 w-full overflow-hidden rounded-full bg-[var(--rc-bg-secondary)]',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-200 ease-out',
          'bg-[var(--rc-primary)]',
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
