import { NodeTone, PatternCategory, PointerBadge } from '../types';

export interface CategoryAccent {
  dot: string;
  pill: string;
  activeRow: string;
  topBar: string;
  text: string;
  border: string;
}

export const CATEGORY_ACCENT: Record<PatternCategory, CategoryAccent> = {
  'Arrays & Windows': {
    dot: 'bg-blue-500',
    pill: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/35',
    activeRow: 'bg-blue-50 text-blue-900 ring-1 ring-blue-300 dark:bg-blue-500/20 dark:text-blue-100 dark:ring-blue-400/50',
    topBar: 'bg-gradient-to-r from-blue-500 via-sky-500 to-cyan-500',
    text: 'text-blue-600 dark:text-blue-400',
    border: 'border-l-blue-500',
  },
  'Search & Intervals': {
    dot: 'bg-amber-500',
    pill: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35',
    activeRow: 'bg-amber-50 text-amber-950 ring-1 ring-amber-300 dark:bg-amber-500/20 dark:text-amber-100 dark:ring-amber-400/50',
    topBar: 'bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-400',
    text: 'text-amber-600 dark:text-amber-400',
    border: 'border-l-amber-500',
  },
  'Linked Lists & Stacks': {
    dot: 'bg-violet-500',
    pill: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/35',
    activeRow: 'bg-violet-50 text-violet-950 ring-1 ring-violet-300 dark:bg-violet-500/20 dark:text-violet-100 dark:ring-violet-400/50',
    topBar: 'bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500',
    text: 'text-violet-600 dark:text-violet-400',
    border: 'border-l-violet-500',
  },
  'Heaps & Merging': {
    dot: 'bg-teal-500',
    pill: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/35',
    activeRow: 'bg-teal-50 text-teal-950 ring-1 ring-teal-300 dark:bg-teal-500/20 dark:text-teal-100 dark:ring-teal-400/50',
    topBar: 'bg-gradient-to-r from-teal-500 via-cyan-500 to-sky-500',
    text: 'text-teal-600 dark:text-teal-400',
    border: 'border-l-teal-500',
  },
  'Trees & Grids': {
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35',
    activeRow: 'bg-emerald-50 text-emerald-950 ring-1 ring-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-100 dark:ring-emerald-400/50',
    topBar: 'bg-gradient-to-r from-emerald-500 via-green-500 to-teal-500',
    text: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-l-emerald-500',
  },
  'Advanced Graphs & DP': {
    dot: 'bg-rose-500',
    pill: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/35',
    activeRow: 'bg-rose-50 text-rose-950 ring-1 ring-rose-300 dark:bg-rose-500/20 dark:text-rose-100 dark:ring-rose-400/50',
    topBar: 'bg-gradient-to-r from-rose-500 via-pink-500 to-orange-400',
    text: 'text-rose-600 dark:text-rose-400',
    border: 'border-l-rose-500',
  },
};

export const TONE_BOX_CLASS: Record<NodeTone, string> = {
  default:
    'border-slate-300 bg-white text-slate-900 dark:border-slate-600/80 dark:bg-[#1A211C] dark:text-[#EDF1EE]',
  active:
    'border-blue-500 bg-gradient-to-b from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/25 ring-2 ring-blue-400/40 dark:border-blue-400 dark:from-blue-500 dark:to-indigo-600 dark:text-white dark:ring-blue-400/40',
  window:
    'border-amber-500 bg-amber-100 text-amber-950 shadow-sm shadow-amber-500/15 dark:border-amber-400 dark:bg-amber-500/25 dark:text-amber-100',
  found:
    'border-emerald-500 bg-emerald-100 text-emerald-950 shadow-sm shadow-emerald-500/15 dark:border-emerald-400 dark:bg-emerald-500/25 dark:text-emerald-100',
  discarded:
    'border-rose-200 bg-rose-50/60 text-slate-400 opacity-65 dark:border-rose-900/40 dark:bg-[#131715] dark:text-slate-500',
  secondary:
    'border-violet-500 bg-violet-100 text-violet-950 shadow-sm dark:border-violet-400 dark:bg-violet-500/25 dark:text-violet-100',
};

export const TONE_SVG_FILL: Record<NodeTone, { fill: string; stroke: string; text: string }> = {
  default: { fill: 'var(--rc-surface)', stroke: '#64748B', text: 'var(--rc-text)' },
  active: { fill: '#2563EB', stroke: '#1D4ED8', text: '#FFFFFF' },
  window: { fill: '#FDE68A', stroke: '#D97706', text: '#78350F' },
  found: { fill: '#BBF7D0', stroke: '#16A34A', text: '#14532D' },
  discarded: { fill: '#E2E8F0', stroke: '#94A3B8', text: '#64748B' },
  secondary: { fill: '#DDD6FE', stroke: '#7C3AED', text: '#4C1D95' },
};

export const POINTER_BADGE_CLASS: Record<NonNullable<PointerBadge['tone']>, string> = {
  blue: 'bg-blue-600 text-white shadow-sm shadow-blue-500/30',
  amber: 'bg-amber-500 text-white shadow-sm shadow-amber-500/30',
  emerald: 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/30',
  rose: 'bg-rose-500 text-white shadow-sm shadow-rose-500/30',
  violet: 'bg-violet-600 text-white shadow-sm shadow-violet-500/30',
};

export const TONE_EDGE_STROKE: Record<NodeTone, string> = {
  default: '#94A3B8',
  active: '#2563EB',
  window: '#F59E0B',
  found: '#16A34A',
  discarded: '#CBD5E1',
  secondary: '#7C3AED',
};

export const DIFFICULTY_BADGE_CLASS: Record<string, string> = {
  Beginner: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  Easy: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  Intermediate: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  Advanced: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  Hard: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
};
