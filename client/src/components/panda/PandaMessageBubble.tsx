import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Award, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { PandaMessage } from './types';

interface PandaMessageBubbleProps {
  message: PandaMessage | null;
  onDismiss: () => void;
  animationsEnabled?: boolean;
}

export function PandaMessageBubble({
  message,
  onDismiss,
  animationsEnabled = true,
}: PandaMessageBubbleProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = animationsEnabled && !prefersReducedMotion;

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={shouldAnimate ? { opacity: 0, y: 8, scale: 0.96 } : { opacity: 1 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={shouldAnimate ? { opacity: 0, y: 6, scale: 0.96 } : { opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className={cn(
            'relative mb-2 max-w-[240px] rounded-xl border p-3 pr-8 text-xs font-medium leading-relaxed shadow-elevated',
            message.tone === 'celebration'
              ? 'border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]'
              : message.tone === 'encouraging'
                ? 'border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]'
                : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)]',
          )}
        >
          {message.badge && (
            <div className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-wash)] px-2 py-0.5 text-[10px] font-bold text-[var(--rc-success-text)]">
              <Award className="size-3" aria-hidden="true" />
              <span>{message.badge}</span>
            </div>
          )}
          <p className="text-pretty">{message.text}</p>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss panda message"
            className="absolute right-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-md text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
