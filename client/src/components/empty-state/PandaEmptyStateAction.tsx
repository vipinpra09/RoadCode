import React from 'react';
import { Button } from '../ui/button';

export function PandaEmptyStateAction({
  actionLabel,
  onAction,
  action,
  compact = false,
}: {
  actionLabel?: string;
  onAction?: () => void;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  if (action) {
    return <div className={compact ? 'mt-3.5' : 'mt-5'}>{action}</div>;
  }

  if (!actionLabel || !onAction) return null;

  return (
    <div className={compact ? 'mt-3.5' : 'mt-5'}>
      <Button
        type="button"
        size={compact ? 'sm' : 'md'}
        onClick={onAction}
        className="rounded-xl bg-emerald-700 font-semibold text-white shadow-sm transition-all duration-150 hover:bg-emerald-800 hover:shadow-md focus-visible:ring-emerald-600 active:scale-[0.985] dark:bg-emerald-600 dark:hover:bg-emerald-500"
      >
        {actionLabel}
      </Button>
    </div>
  );
}
