import React, { useState } from 'react';
import { cn } from '../../lib/utils';
import { PandaEmptyStateAction } from './PandaEmptyStateAction';
import {
  PandaIllustration,
  type PandaEmptyStateType,
  type PandaMood,
} from './PandaIllustration';
import { PandaMessage } from './PandaMessage';

export interface PandaEmptyStateProps {
  type?: PandaEmptyStateType;
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  action?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  celebrate?: boolean;
  className?: string;
}

const DEFAULT_CONTENT: Record<
  PandaEmptyStateType,
  { title: string; description: string }
> = {
  roadmaps: {
    title: 'Your learning journey starts here.',
    description:
      "Your panda is waiting for its first roadmap. Let's give it something exciting to explore!",
  },
  tasks: {
    title: 'Nothing on the checklist yet.',
    description:
      "Your panda is taking a little break. Add your first task and let's get moving!",
  },
  achievements: {
    title: 'Your trophy shelf is empty.',
    description:
      'Every great developer starts somewhere. Complete your first milestone to unlock an achievement.',
  },
  activity: {
    title: 'Your learning story begins today.',
    description:
      'Your activity timeline is waiting for its first entry. Complete a topic to get started.',
  },
  search: {
    title: 'Hmm... where did everything go?',
    description:
      "Your panda couldn't find anything matching that search. Try another keyword.",
  },
  bookmarks: {
    title: 'Nothing saved for later.',
    description:
      'Found something useful? Save it here so your panda can help you find it again.',
  },
  notifications: {
    title: 'All quiet here!',
    description:
      'No new notifications. Your panda is enjoying the peaceful moment.',
  },
  generic: {
    title: 'Nothing here just yet.',
    description:
      'Your panda is resting peacefully until something new arrives.',
  },
};

export function PandaEmptyState({
  type = 'generic',
  title,
  description,
  actionLabel,
  onAction,
  action,
  size = 'md',
  celebrate = false,
  className,
}: PandaEmptyStateProps) {
  const [isHovered, setIsHovered] = useState(false);

  const fallback = DEFAULT_CONTENT[type];
  const resolvedTitle = title ?? fallback.title;
  const resolvedDescription = description ?? fallback.description;

  let mood: PandaMood = type === 'search' ? 'thinking' : 'sleep';
  if (celebrate) {
    mood = 'happy';
  } else if (isHovered && type !== 'search') {
    mood = 'wake';
  }

  const isCompact = size === 'sm';

  return (
    <div
      data-empty-state-type={type}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-200/80 bg-gradient-to-b from-emerald-50/40 via-white to-white text-center transition-colors duration-200 hover:border-emerald-300/90 dark:border-emerald-900/45 dark:from-emerald-950/20 dark:via-[#0B0F0D]/90 dark:to-[#090C0A]/95',
        size === 'sm' && 'px-4 py-6',
        size === 'md' && 'px-6 py-10',
        size === 'lg' && 'px-8 py-14',
        className,
      )}
    >
      <div
        className={cn(
          'w-full transition-transform duration-300',
          size === 'sm' && 'max-w-[148px]',
          size === 'md' && 'max-w-[210px]',
          size === 'lg' && 'max-w-[250px]',
        )}
      >
        <PandaIllustration type={type} mood={mood} />
      </div>

      <PandaMessage
        title={resolvedTitle}
        description={resolvedDescription}
        compact={isCompact}
        className={isCompact ? 'mt-2' : 'mt-3'}
      />

      <PandaEmptyStateAction
        actionLabel={actionLabel}
        onAction={onAction}
        action={action}
        compact={isCompact}
      />
    </div>
  );
}
