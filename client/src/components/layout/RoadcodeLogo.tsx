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
      <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border !border-slate-200 !bg-white shadow-sm dark:!border-slate-800">
        <img
          src="/images/roadcode-logo.svg"
          alt="RoadCode logo"
          className="h-full w-full object-contain"
        />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            Road<span className="text-blue-600 dark:text-blue-400">Code</span>
          </span>
          <span className="mt-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Learning Workspace
          </span>
        </div>
      )}
    </div>
  );
}
