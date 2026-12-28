import { cn } from '../../lib/utils';
import type { RoadmapSectionPreview } from './RoadmapCard';

function nodeFill(status?: string) {
  switch (status) {
    case 'COMPLETED':
      return 'border-[var(--rc-success-border)] bg-[var(--rc-success-bg)] text-[var(--rc-success-text)]';
    case 'IN_PROGRESS':
      return 'border-blue-500 bg-blue-50 text-blue-800 dark:border-blue-500/70 dark:bg-blue-500/20 dark:text-blue-200';
    case 'ON_HOLD':
      return 'border-[var(--rc-warning-border)] bg-[var(--rc-warning-bg)] text-[var(--rc-warning-text)]';
    default:
      return 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)]';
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
      return 'bg-[var(--rc-border)]';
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
      <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-[var(--rc-border)] roadcode-dot-canvas text-xs text-[var(--rc-text-secondary)]">
        Empty visual map — open editor to add phases
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-[var(--rc-border)] roadcode-dot-canvas p-3">
      {/* Horizontal Phase Spine */}
      <div className="relative flex items-start justify-between gap-2">
        {/* Connecting SVG spine behind phase nodes */}
        <svg
          className="pointer-events-none absolute left-6 right-6 top-3.5 h-3 w-[calc(100%-3rem)]"
          preserveAspectRatio="none"
          viewBox="0 0 100 10"
          aria-hidden="true"
        >
          <line
            x1="0"
            y1="5"
            x2="100"
            y2="5"
            stroke="var(--rc-primary)"
            strokeWidth="2"
            strokeOpacity="0.55"
            strokeDasharray="4 2"
          />
        </svg>

        {visibleSections.map((sec, idx) => (
          <div key={sec.id} className="relative z-10 flex flex-1 flex-col items-center min-w-0">
            {/* Phase Node */}
            <div className="rounded-lg border border-[var(--rc-forest-line)] bg-[var(--rc-forest)] px-2 py-1 text-center shadow-sm max-w-full">
              <span className="block truncate text-[10px] font-bold text-[#fffdf8]">
                {sec.phaseLabel || `P${idx + 1}`}: {sec.title}
              </span>
            </div>

            {/* Vertical Branch Stem */}
            {sec.topics.length > 0 && (
              <div className="h-2.5 w-0.5 bg-[var(--rc-border)]" />
            )}

            {/* Topic Leaf Nodes */}
            <div className="flex w-full flex-col gap-1">
              {sec.topics.slice(0, 2).map((top) => (
                <div
                  key={top.id}
                  className={cn(
                    'flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-[10px] font-medium shadow-sm',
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

      <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[var(--rc-text-secondary)]">
        <span>{sections.length} phases mapped</span>
        <span>{totalTopics} visual nodes</span>
      </div>
    </div>
  );
}
