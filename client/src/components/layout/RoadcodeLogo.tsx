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
      <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--rc-border)] bg-white shadow-sm">
        <img
          src="/images/roadcode-logo.svg"
          alt="RoadCode logo"
          className="h-full w-full object-contain"
        />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-lg font-extrabold tracking-tight text-[var(--rc-text)]">
            Road<span className="text-[var(--rc-primary)]">Code</span>
          </span>
          <span className="mt-0.5 whitespace-nowrap text-[10px] font-medium text-[var(--rc-text-secondary)]">
            Learning Workspace
          </span>
        </div>
      )}
    </div>
  );
}
