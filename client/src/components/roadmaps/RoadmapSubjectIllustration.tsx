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

const IMAGE_PATHS: Record<SubjectTheme, string> = {
  dsa: '/images/roadmaps/dsa.jpg',
  ml: '/images/roadmaps/ml.jpg',
  graphics: '/images/roadmaps/graphics.jpg',
  data: '/images/roadmaps/data.jpg',
  web: '/images/roadmaps/web.jpg',
  default: '/images/roadmaps/default.jpg',
};

export function getSubjectImagePath(category: string, title: string): string {
  return IMAGE_PATHS[detectSubjectTheme(category, title)];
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

  return (
    <div
      className={cn(
        'relative flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border !border-slate-200/80 !bg-white p-1 shadow-2xs',
        className,
      )}
      aria-hidden="true"
    >
      <img
        src={IMAGE_PATHS[theme]}
        alt=""
        loading="lazy"
        className="h-full w-full object-contain"
      />
    </div>
  );
}
