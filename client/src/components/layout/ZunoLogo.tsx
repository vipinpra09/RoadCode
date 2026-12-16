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
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] shadow-2xs dark:border-slate-700/80 dark:bg-slate-900">
        <svg
          width="24"
          height="24"
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
        >
          {/* Top Terracotta Fold */}
          <path d="M5 6H31L24 12H5V6Z" fill="#C2410C" />
          {/* Bottom Terracotta Fold */}
          <path d="M12 24H31V30H5L12 24Z" fill="#EA580C" />
          {/* Diagonal Cobalt Origami Ribbon */}
          <path d="M31 6L12 24L5 30L24 12L31 6Z" fill="#2563EB" />
          {/* Crisp Fold Crease Highlights */}
          <path d="M24 12L31 6L26 12H24Z" fill="#1D4ED8" />
          <path d="M5 30L12 24H10L5 30Z" fill="#1D4ED8" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-lg font-extrabold tracking-tight text-[#1C1917] dark:text-white">
            ZUNO
          </span>
          <span className="text-[10px] font-semibold tracking-wider text-stone-500 dark:text-slate-400">
            LEARNING OS
          </span>
        </div>
      )}
    </div>
  );
}
