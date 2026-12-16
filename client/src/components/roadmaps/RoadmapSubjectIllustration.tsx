import { cn } from '../../lib/utils';

type SubjectTheme = 'dsa' | 'ml' | 'graphics' | 'data' | 'web' | 'default';

export function detectSubjectTheme(category: string, title: string): SubjectTheme {
  const text = `${category} ${title}`.toLowerCase();
  if (
    text.includes('algorithm') ||
    text.includes('dsa') ||
    text.includes('data structure') ||
    text.includes('faang')
  ) {
    return 'dsa';
  }
  if (
    text.includes('machine learning') ||
    text.includes('deep learning') ||
    text.includes('ai') ||
    text.includes('neural') ||
    text.includes('nlp')
  ) {
    return 'ml';
  }
  if (
    text.includes('graphic') ||
    text.includes('game') ||
    text.includes('shader') ||
    text.includes('3d') ||
    text.includes('webgl')
  ) {
    return 'graphics';
  }
  if (
    text.includes('data engineering') ||
    text.includes('database') ||
    text.includes('sql') ||
    text.includes('pipeline') ||
    text.includes('cloud') ||
    text.includes('system')
  ) {
    return 'data';
  }
  if (
    text.includes('web') ||
    text.includes('react') ||
    text.includes('frontend') ||
    text.includes('fullstack') ||
    text.includes('typescript')
  ) {
    return 'web';
  }
  return 'default';
}

export function RoadmapSubjectIllustration({
  category,
  title,
  className,
}: {
  category: string;
  title: string;
  className?: string;
}) {
  const theme = detectSubjectTheme(category, title);

  const bgClasses: Record<SubjectTheme, string> = {
    dsa: 'from-blue-50 via-indigo-50 to-emerald-50 border-blue-200/70 dark:from-blue-500/15 dark:via-indigo-500/15 dark:to-emerald-500/15 dark:border-blue-500/30',
    ml: 'from-violet-50 via-fuchsia-50 to-blue-50 border-violet-200/70 dark:from-violet-500/15 dark:via-fuchsia-500/15 dark:to-blue-500/15 dark:border-violet-500/30',
    graphics:
      'from-emerald-50 via-teal-50 to-cyan-50 border-emerald-200/70 dark:from-emerald-500/15 dark:via-teal-500/15 dark:to-cyan-500/15 dark:border-emerald-500/30',
    data: 'from-amber-50 via-orange-50 to-rose-50 border-amber-200/70 dark:from-amber-500/15 dark:via-orange-500/15 dark:to-rose-500/15 dark:border-amber-500/30',
    web: 'from-sky-50 via-blue-50 to-indigo-50 border-sky-200/70 dark:from-sky-500/15 dark:via-blue-500/15 dark:to-indigo-500/15 dark:border-sky-500/30',
    default:
      'from-blue-50 via-slate-50 to-violet-50 border-slate-200/80 dark:from-blue-500/15 dark:via-slate-800/40 dark:to-violet-500/15 dark:border-slate-700',
  };

  return (
    <div
      className={cn(
        'relative flex h-14 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border bg-gradient-to-br shadow-2xs',
        bgClasses[theme],
        className,
      )}
      aria-hidden="true"
    >
      {theme === 'dsa' && (
        <svg viewBox="0 0 64 56" className="h-12 w-14" fill="none">
          <line x1="32" y1="14" x2="17" y2="28" stroke="#6366F1" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="32" y1="14" x2="47" y2="28" stroke="#6366F1" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="17" y1="28" x2="10" y2="43" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />
          <line x1="17" y1="28" x2="24" y2="43" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="13" r="6" fill="#2563EB" />
          <circle cx="17" cy="28" r="5" fill="#4F46E5" />
          <circle cx="47" cy="28" r="5" fill="#10B981" />
          <circle cx="10" cy="43" r="4" fill="#34D399" />
          <circle cx="24" cy="43" r="4" fill="#60A5FA" />
          <path d="M40 41L44 37L40 33" stroke="#1E40AF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M51 33L47 37L51 41" stroke="#1E40AF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}

      {theme === 'ml' && (
        <svg viewBox="0 0 64 56" className="h-12 w-14" fill="none">
          <line x1="14" y1="16" x2="32" y2="12" stroke="#A855F7" strokeWidth="1.8" />
          <line x1="14" y1="16" x2="32" y2="28" stroke="#8B5CF6" strokeWidth="1.8" />
          <line x1="14" y1="40" x2="32" y2="28" stroke="#8B5CF6" strokeWidth="1.8" />
          <line x1="14" y1="40" x2="32" y2="44" stroke="#6366F1" strokeWidth="1.8" />
          <line x1="32" y1="12" x2="50" y2="28" stroke="#EC4899" strokeWidth="2" />
          <line x1="32" y1="28" x2="50" y2="28" stroke="#3B82F6" strokeWidth="2" />
          <line x1="32" y1="44" x2="50" y2="28" stroke="#8B5CF6" strokeWidth="2" />
          <circle cx="14" cy="16" r="4.5" fill="#8B5CF6" />
          <circle cx="14" cy="40" r="4.5" fill="#6366F1" />
          <circle cx="32" cy="12" r="4.5" fill="#EC4899" />
          <circle cx="32" cy="28" r="5.5" fill="#7C3AED" />
          <circle cx="32" cy="44" r="4.5" fill="#3B82F6" />
          <circle cx="50" cy="28" r="6" fill="#2563EB" />
          <circle cx="50" cy="28" r="2.5" fill="#FFFFFF" />
        </svg>
      )}

      {theme === 'graphics' && (
        <svg viewBox="0 0 64 56" className="h-12 w-14" fill="none">
          <polygon points="32,8 50,18 32,28 14,18" fill="#34D399" stroke="#059669" strokeWidth="1.8" />
          <polygon points="14,18 32,28 32,47 14,37" fill="#10B981" stroke="#047857" strokeWidth="1.8" />
          <polygon points="50,18 32,28 32,47 50,37" fill="#06B6D4" stroke="#0E7490" strokeWidth="1.8" />
          <circle cx="51" cy="13" r="3" fill="#F59E0B" />
          <circle cx="12" cy="13" r="2" fill="#3B82F6" />
        </svg>
      )}

      {theme === 'data' && (
        <svg viewBox="0 0 64 56" className="h-12 w-14" fill="none">
          <ellipse cx="26" cy="15" rx="13" ry="5" fill="#F59E0B" />
          <path d="M13 15V26C13 28.8 18.8 31 26 31C33.2 31 39 28.8 39 26V15" fill="#FBBF24" stroke="#D97706" strokeWidth="1.6" />
          <path d="M13 26V37C13 39.8 18.8 42 26 42C33.2 42 39 39.8 39 37V26" fill="#FDE68A" stroke="#D97706" strokeWidth="1.6" />
          <path d="M41 24H53M53 24L49 20M53 24L49 28" stroke="#EA580C" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="48" cy="39" r="5" fill="#FB7185" />
        </svg>
      )}

      {(theme === 'web' || theme === 'default') && (
        <svg viewBox="0 0 64 56" className="h-12 w-14" fill="none">
          <rect x="10" y="10" width="44" height="34" rx="6" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2" />
          <path d="M10 18H54" stroke="#2563EB" strokeWidth="2" />
          <circle cx="16" cy="14" r="1.7" fill="#EF4444" />
          <circle cx="21" cy="14" r="1.7" fill="#F59E0B" />
          <circle cx="26" cy="14" r="1.7" fill="#10B981" />
          <path d="M24 27L19 32L24 37" stroke="#1D4ED8" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 27L45 32L40 37" stroke="#1D4ED8" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M34 25L30 39" stroke="#7C3AED" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}
