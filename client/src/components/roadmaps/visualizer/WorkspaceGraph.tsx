import { ArrowDown, Expand, LocateFixed, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { memo, useEffect, useRef, useState, type PointerEvent } from 'react';
import { cn, formatMinutes } from '../../../lib/utils';
import type { TopicDetail } from '../../../pages/RoadmapDetailPage';
import { Button } from '../../ui/button';
import { WorkspaceStatus, topicStateLabel } from './WorkspaceStatus';
import type { WorkspaceSection } from './workspaceTopics';

interface PhaseProps {
  section: WorkspaceSection;
  index: number;
  selectedId?: string;
  currentId?: string;
  blocked: ReadonlyMap<string, string[]>;
  showCompleted: boolean;
  onSelect: (id: string) => void;
}

const GraphNode = memo(function GraphNode({
  topic,
  selected,
  current,
  locked,
  onSelect,
}: {
  topic: TopicDetail;
  selected: boolean;
  current: boolean;
  locked: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      data-workspace-node={topic.id}
      aria-pressed={selected}
      onClick={() => onSelect(topic.id)}
      className={cn(
        "relative before:pointer-events-none before:absolute before:-top-3 before:left-1/2 before:h-3 before:border-l before:border-slate-300 before:content-[''] dark:before:border-slate-700 flex min-h-[76px] min-w-0 items-start gap-2.5 rounded-xl border px-3 py-3 text-left shadow-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
        selected
          ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/20 dark:border-blue-400 dark:bg-blue-950'
          : 'border-slate-200 bg-white hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500',
      )}
    >
      <span className="mt-0.5">
        <WorkspaceStatus topic={topic} current={current} locked={locked} />
      </span>
      <span className="min-w-0">
        <span className="block break-words text-sm font-semibold leading-snug">{topic.title}</span>
        <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">
          {topicStateLabel(topic, current, locked)} · {formatMinutes(topic.estimatedMinutes)}
        </span>
      </span>
    </button>
  );
});

function Phase({
  section,
  index,
  selectedId,
  currentId,
  blocked,
  showCompleted,
  onSelect,
}: PhaseProps) {
  const visible = section.topics.filter((topic) => showCompleted || topic.status !== 'COMPLETED');
  const done = section.topics.filter((topic) => topic.status === 'COMPLETED').length;
  return (
    <section data-workspace-phase={section.id} className="min-w-0">
      {index > 0 && (
        <div
          className="flex h-7 items-center justify-center text-slate-400 dark:text-slate-500"
          aria-hidden="true"
        >
          <ArrowDown size={19} />
        </div>
      )}
      <div className="rounded-2xl border border-slate-200 bg-white/80 p-3 dark:border-slate-800 dark:bg-[#101828]/90">
        <div className="flex items-start gap-3 px-1 pb-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-100 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
            {String(index + 1).padStart(2, '0')}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="break-words font-display text-sm font-bold">{section.title}</h3>
            <p className="mt-0.5 break-words text-xs text-slate-600 dark:text-slate-400">
              {section.phaseLabel || `Phase ${index + 1}`} · {done}/{section.topics.length} complete
            </p>
          </div>
        </div>
        {visible.length ? (
          <div className="relative grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.5rem),1fr))] gap-2.5 border-t border-slate-200 pt-3 dark:border-slate-700">
            {visible.map((topic) => (
              <GraphNode
                key={topic.id}
                topic={topic}
                selected={topic.id === selectedId}
                current={topic.id === currentId}
                locked={blocked.has(topic.id)}
                onSelect={onSelect}
              />
            ))}
          </div>
        ) : (
          <p className="px-1 text-xs text-slate-600 dark:text-slate-400">
            {section.topics.length
              ? 'Completed topics are hidden.'
              : 'No topics in this phase yet.'}
          </p>
        )}
      </div>
    </section>
  );
}

export const WorkspaceGraph = memo(function WorkspaceGraph({
  sections,
  selectedId,
  currentId,
  blocked,
  onSelect,
  reveal,
}: Omit<PhaseProps, 'section' | 'index' | 'showCompleted'> & {
  sections: WorkspaceSection[];
  reveal: { topicId?: string; phaseId?: string } | null;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [width, setWidth] = useState<number>();
  const [zoom, setZoom] = useState(1);
  const [showCompleted, setShowCompleted] = useState(true);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = viewport.current;
    if (!element || !reveal) return;
    const candidates = element.querySelectorAll<HTMLElement>(
      reveal.topicId ? '[data-workspace-node]' : '[data-workspace-phase]',
    );
    const target = [...candidates].find((node) =>
      reveal.topicId
        ? node.dataset.workspaceNode === reveal.topicId
        : node.dataset.workspacePhase === reveal.phaseId,
    );
    if (!target) return;
    const frame = element.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    element.scrollTo({
      top: element.scrollTop + rect.top - frame.top - 20,
      left: element.scrollLeft + rect.left - frame.left - (frame.width - rect.width) / 2,
    });
  }, [reveal, showCompleted]);

  const updateZoom = (next: number) => {
    const element = viewport.current;
    if (!element) return;
    const scrollRatio = next / zoom;
    const x =
      (element.scrollLeft + element.clientWidth / 2) * scrollRatio - element.clientWidth / 2;
    const y =
      (element.scrollTop + element.clientHeight / 2) * scrollRatio - element.clientHeight / 2;
    setZoom(next);
    requestAnimationFrame(() => element.scrollTo(x, y));
  };

  const reset = (fit: boolean) => {
    const element = viewport.current;
    const graph = content.current;
    if (!element || !graph) return;
    const height = graph.getBoundingClientRect().height / zoom;
    setZoom(fit && height ? Math.max(0.05, Math.min(1, element.clientHeight / height)) : 1);
    requestAnimationFrame(() => element.scrollTo(0, 0));
  };

  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    if (
      event.pointerType !== 'mouse' ||
      event.button !== 0 ||
      (event.target as HTMLElement).closest('button')
    )
      return;
    const el = event.currentTarget;
    drag.current = { x: event.clientX, y: event.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(event.pointerId);
    el.dataset.panning = 'true';
  };

  const endPan = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    delete event.currentTarget.dataset.panning;
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-slate-200 px-2 py-1.5 dark:border-slate-800">
        <label className="flex min-h-9 cursor-pointer items-center gap-2 px-1 text-xs font-medium">
          <input
            type="checkbox"
            className="accent-blue-600"
            checked={showCompleted}
            onChange={(event) => setShowCompleted(event.target.checked)}
          />
          Show completed
        </label>
        <div className="flex items-center" aria-label="Graph controls" role="group">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Zoom out"
            title="Zoom out"
            disabled={zoom <= 0.15}
            onClick={() => updateZoom(Math.max(0.15, zoom - 0.15))}
          >
            <ZoomOut size={16} />
          </Button>
          <span className="w-10 text-center text-xs tabular-nums" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Zoom in"
            title="Zoom in"
            disabled={zoom >= 1.6}
            onClick={() => updateZoom(Math.min(1.6, zoom + 0.15))}
          >
            <ZoomIn size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fit to view"
            title="Fit to view"
            onClick={() => reset(true)}
          >
            <Expand size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Reset graph view"
            title="Reset graph view"
            onClick={() => reset(false)}
          >
            <RotateCcw size={15} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Locate selected topic"
            title="Locate selected topic"
            disabled={!selectedId}
            onClick={() => {
              const selected = [
                ...(viewport.current?.querySelectorAll<HTMLElement>('[data-workspace-node]') ?? []),
              ].find((node) => node.dataset.workspaceNode === selectedId);
              selected?.focus();
            }}
          >
            <LocateFixed size={16} />
          </Button>
        </div>
      </div>
      <div
        ref={viewport}
        role="region"
        aria-label="Roadmap flow graph"
        tabIndex={0}
        onPointerDown={startPan}
        onPointerMove={(event) => {
          if (!drag.current) return;
          event.currentTarget.scrollTo(
            drag.current.left + drag.current.x - event.clientX,
            drag.current.top + drag.current.y - event.clientY,
          );
        }}
        onLostPointerCapture={endPan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        className="roadcode-dot-canvas min-h-0 flex-1 cursor-grab overflow-auto overscroll-contain focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 data-[panning=true]:cursor-grabbing data-[panning=true]:select-none"
      >
        <div
          ref={content}
          className="mx-auto origin-top p-3 sm:p-4"
          style={{ width: width ? Math.min(width, 1040) : '100%', zoom }}
        >
          {sections.map((section, index) => (
            <Phase
              key={section.id}
              section={section}
              index={index}
              selectedId={selectedId}
              currentId={currentId}
              blocked={blocked}
              showCompleted={showCompleted}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
