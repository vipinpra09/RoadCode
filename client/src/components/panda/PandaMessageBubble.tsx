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
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-[#142018] dark:text-emerald-100'
              : message.tone === 'encouraging'
                ? 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-500/35 dark:bg-[#1C1A14] dark:text-amber-100'
                : 'border-slate-200/90 bg-white text-slate-800 dark:border-slate-700/80 dark:bg-[#141916] dark:text-[#EDF1EE]',
          )}
        >
          {message.badge && (
            <div className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
              <Award className="size-3" aria-hidden="true" />
              <span>{message.badge}</span>
            </div>
          )}
          <p className="text-pretty">{message.text}</p>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss panda message"
            className="absolute right-1.5 top-1.5 inline-flex size-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
