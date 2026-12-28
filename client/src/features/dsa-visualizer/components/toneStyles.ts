import { NodeTone, PatternCategory, PointerBadge } from '../types';

export interface CategoryAccent {
  dot: string;
  pill: string;
  activeRow: string;
  topBar: string;
  text: string;
  border: string;
}

const CHROME_ACCENT: CategoryAccent = {
  dot: 'bg-[var(--rc-primary)]',
  pill: 'bg-[var(--rc-wash)] text-[var(--rc-primary)] border-[var(--rc-border)]',
  activeRow: 'bg-[var(--rc-wash)] text-[var(--rc-primary)] border border-[var(--rc-border)]',
  topBar: 'bg-[var(--rc-primary)]',
  text: 'text-[var(--rc-primary)]',
  border: 'border-l-[var(--rc-primary)]',
};

export const CATEGORY_ACCENT: Record<PatternCategory, CategoryAccent> = {
  'Arrays & Windows': CHROME_ACCENT,
  'Search & Intervals': CHROME_ACCENT,
  'Linked Lists & Stacks': CHROME_ACCENT,
  'Heaps & Merging': CHROME_ACCENT,
  'Trees & Grids': CHROME_ACCENT,
  'Advanced Graphs & DP': CHROME_ACCENT,
};

export const TONE_BOX_CLASS: Record<NodeTone, string> = {
  default:
    'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)]',
  active:
    'border-blue-500 bg-gradient-to-b from-blue-500 to-blue-600 text-white shadow-md shadow-blue-500/25 ring-2 ring-blue-400/40 dark:border-blue-400 dark:from-blue-500 dark:to-indigo-600 dark:text-white dark:ring-blue-400/40',
  window:
    'border-amber-500 bg-amber-100 text-amber-950 shadow-sm shadow-amber-500/15 dark:border-amber-400 dark:bg-amber-500/25 dark:text-amber-100',
  found:
    'border-emerald-500 bg-emerald-100 text-emerald-950 shadow-sm shadow-emerald-500/15 dark:border-emerald-400 dark:bg-emerald-500/25 dark:text-emerald-100',
  discarded:
    'border-rose-200 bg-rose-50/70 text-[var(--rc-text-secondary)] opacity-70 dark:border-rose-900/50 dark:bg-rose-950/25 dark:text-[var(--rc-text-secondary)]',
  secondary:
    'border-violet-500 bg-violet-100 text-violet-950 shadow-sm dark:border-violet-400 dark:bg-violet-500/25 dark:text-violet-100',
};

export const TONE_SVG_FILL: Record<NodeTone, { fill: string; stroke: string; text: string }> = {
  default: { fill: 'var(--rc-surface)', stroke: 'var(--rc-text-secondary)', text: 'var(--rc-text)' },
  active: { fill: '#2563EB', stroke: '#1D4ED8', text: '#FFFFFF' },
  window: { fill: '#FDE68A', stroke: '#D97706', text: '#78350F' },
  found: { fill: '#BBF7D0', stroke: '#16A34A', text: '#14532D' },
  discarded: { fill: 'var(--rc-bg-secondary)', stroke: 'var(--rc-border)', text: 'var(--rc-text-secondary)' },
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
  default: 'var(--rc-text-secondary)',
  active: '#2563EB',
  window: '#F59E0B',
  found: '#16A34A',
  discarded: 'var(--rc-border)',
  secondary: '#7C3AED',
};

export const DIFFICULTY_BADGE_CLASS: Record<string, string> = {
  Beginner: 'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)] border-[var(--rc-success-border)]',
  Easy: 'bg-[var(--rc-success-bg)] text-[var(--rc-success-text)] border-[var(--rc-success-border)]',
  Intermediate: 'bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)] border-[var(--rc-warning-border)]',
  Medium: 'bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)] border-[var(--rc-warning-border)]',
  Advanced: 'bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)] border-[var(--rc-danger-border)]',
  Hard: 'bg-[var(--rc-danger-bg)] text-[var(--rc-danger-text)] border-[var(--rc-danger-border)]',
};
