import React from 'react';
import { cn } from '../../lib/utils';

export function PandaMessage({
  title,
  description,
  compact = false,
  className,
}: {
  title: string;
  description: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center text-center', className)}>
      <h3
        className={cn(
          'font-display font-bold tracking-tight text-[var(--rc-text)]',
          compact ? 'text-sm' : 'text-base sm:text-lg',
        )}
      >
        {title}
      </h3>
      <p
        className={cn(
          'mt-1.5 leading-relaxed text-[var(--rc-text-secondary)]',
          compact ? 'max-w-xs text-xs' : 'max-w-md text-sm',
        )}
      >
        {description}
      </p>
    </div>
  );
}
