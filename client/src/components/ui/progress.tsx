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
        'h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800',
        className,
        label,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-200 ease-out',
          clamped >= 100 ? 'bg-emerald-500' : 'bg-blue-600 dark:bg-blue-500',
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
