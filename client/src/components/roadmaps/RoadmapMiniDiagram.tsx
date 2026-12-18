import { cn } from '../../lib/utils';
import type { RoadmapSectionPreview } from './RoadmapCard';

function nodeFill(status?: string) {
  switch (status) {
    case 'COMPLETED':
      return 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-200';
    case 'IN_PROGRESS':
      return 'border-blue-500 bg-blue-50 text-blue-800 dark:border-blue-500/70 dark:bg-blue-500/20 dark:text-blue-200';
    case 'ON_HOLD':
      return 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200';
    default:
      return 'border-slate-300 bg-white text-navy-900 dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-100';
  }
}

function dotFill(status?: string) {
  switch (status) {
    case 'COMPLETED':
      return 'bg-emerald-500';
    case 'IN_PROGRESS':
      return 'bg-blue-600';
    case 'ON_HOLD':
      return 'bg-amber-500';
    default:
      return 'bg-slate-300';
  }
}

/**
 * Renders a crisp miniature visual node-and-connector roadmap preview
 * directly inside roadmap cards so every roadmap is immediately visual.
 */
export function RoadmapMiniDiagram({
  sections,
  totalTopics,
}: {
  sections: RoadmapSectionPreview[];
  totalTopics: number;
}) {
  const visibleSections = sections.slice(0, 3);

  if (visibleSections.length === 0) {
    return (
      <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-200 roadcode-dot-canvas text-xs text-slate-400 dark:border-slate-700">
        Empty visual map — open editor to add phases
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200/80 roadcode-dot-canvas p-3 dark:border-slate-800">
      {/* Horizontal Phase Spine */}
      <div className="relative flex items-start justify-between gap-2">
        {/* Connecting SVG spine behind phase nodes */}
        <svg
          className="pointer-events-none absolute left-6 right-6 top-3.5 h-3 w-[calc(100%-3rem)]"
          preserveAspectRatio="none"
          viewBox="0 0 100 10"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="miniSpineGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          <line
            x1="0"
            y1="5"
            x2="100"
            y2="5"
            stroke="url(#miniSpineGrad)"
            strokeWidth="2.5"
            strokeDasharray="4 2"
          />
        </svg>

        {visibleSections.map((sec, idx) => (
          <div key={sec.id} className="relative z-10 flex flex-1 flex-col items-center min-w-0">
            {/* Phase Node */}
            <div className="rounded-lg border border-navy-900/15 bg-navy-900 px-2 py-1 text-center shadow-2xs max-w-full">
              <span className="block truncate text-[10px] font-bold text-white">
                {sec.phaseLabel || `P${idx + 1}`}: {sec.title}
              </span>
            </div>

            {/* Vertical Branch Stem */}
            {sec.topics.length > 0 && (
              <div className="h-2.5 w-0.5 bg-blue-300" />
            )}

            {/* Topic Leaf Nodes */}
            <div className="flex w-full flex-col gap-1">
              {sec.topics.slice(0, 2).map((top) => (
                <div
                  key={top.id}
                  className={cn(
                    'flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-[10px] font-medium shadow-2xs',
                    nodeFill(top.status),
                  )}
                >
                  <span
                    className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotFill(top.status))}
                  />
                  <span className="truncate">{top.title}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-slate-500">
        <span>{sections.length} phases mapped</span>
        <span>{totalTopics} visual nodes</span>
      </div>
    </div>
  );
}
