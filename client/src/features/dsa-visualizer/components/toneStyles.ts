import { NodeTone, PointerBadge } from '../types';

export const TONE_BOX_CLASS: Record<NodeTone, string> = {
  default:
    'border-slate-200 bg-white text-slate-900 dark:border-slate-700/80 dark:bg-[#1A211C] dark:text-[#EDF1EE]',
  active:
    'border-blue-500 bg-blue-50 text-blue-900 ring-2 ring-blue-500/20 dark:border-[#6FA37A] dark:bg-[#6FA37A]/25 dark:text-[#EDF1EE] dark:ring-[#6FA37A]/30',
  window:
    'border-amber-400 bg-amber-50 text-amber-900 dark:border-[#D6A85E] dark:bg-[#D6A85E]/20 dark:text-[#F4E3C1]',
  found:
    'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-[#6FA37A] dark:bg-[#4D7C5A]/30 dark:text-[#E5F2E8]',
  discarded:
    'border-slate-200/70 bg-slate-100/70 text-slate-400 opacity-70 dark:border-slate-800 dark:bg-[#111613] dark:text-slate-500',
  secondary:
    'border-cyan-500 bg-cyan-50 text-cyan-900 dark:border-[#7BB0A4] dark:bg-[#7BB0A4]/20 dark:text-[#EDF1EE]',
};

export const TONE_SVG_FILL: Record<NodeTone, { fill: string; stroke: string; text: string }> = {
  default: { fill: 'var(--rc-surface)', stroke: '#94A3B8', text: 'var(--rc-text)' },
  active: { fill: '#2563EB', stroke: '#1D4ED8', text: '#FFFFFF' },
  window: { fill: '#FEF3C7', stroke: '#D97706', text: '#78350F' },
  found: { fill: '#DCFCE7', stroke: '#16A34A', text: '#14532D' },
  discarded: { fill: '#E2E8F0', stroke: '#94A3B8', text: '#64748B' },
  secondary: { fill: '#CFFAFE', stroke: '#0891B2', text: '#164E63' },
};

export const POINTER_BADGE_CLASS: Record<NonNullable<PointerBadge['tone']>, string> = {
  blue: 'bg-blue-600 text-white dark:bg-[#4D7C5A] dark:text-white',
  amber: 'bg-amber-500 text-white dark:bg-[#B8893D] dark:text-white',
  emerald: 'bg-emerald-600 text-white dark:bg-[#6FA37A] dark:text-[#0E110F]',
  rose: 'bg-rose-500 text-white dark:bg-[#B86363] dark:text-white',
  violet: 'bg-cyan-600 text-white dark:bg-[#5E8F85] dark:text-white',
};

export const TONE_EDGE_STROKE: Record<NodeTone, string> = {
  default: '#94A3B8',
  active: '#2563EB',
  window: '#D97706',
  found: '#16A34A',
  discarded: '#CBD5E1',
  secondary: '#0891B2',
};

export const DIFFICULTY_BADGE_CLASS: Record<string, string> = {
  Beginner: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  Easy: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  Intermediate: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  Advanced: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  Hard: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
};
