import { cn } from '../../lib/utils';

export function RoadcodeLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border !border-[#E4E4E7] !bg-white shadow-2xs">
        <img
          src="/images/roadcode-logo.svg"
          alt="RoadCode logo"
          className="h-full w-full object-contain"
        />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-lg font-extrabold tracking-tight text-[#09090B] dark:text-white">
            Road<span className="roadcode-gradient-text">Code</span>
          </span>
          <span className="text-[9px] font-semibold tracking-wide text-zinc-500 dark:text-slate-400 whitespace-nowrap">
            Your True Study Companion
          </span>
        </div>
      )}
    </div>
  );
}
