import { cn } from '../../lib/utils';

export function ZunoLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl zuno-gradient-bg shadow-soft">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M5 7H19L7 17H19"
            stroke="white"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="7" r="2" fill="white" />
          <circle cx="5" cy="17" r="2" fill="white" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-lg font-extrabold tracking-tight text-navy-900 dark:text-white">
            ZUNO
          </span>
          <span className="text-[10px] font-medium tracking-wide text-slate-400 dark:text-slate-400">
            LEARNING OS
          </span>
        </div>
      )}
    </div>
  );
}
