import type { TopicStatus } from '@roadcode/shared';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  ExternalLink,
  PauseCircle,
  Play,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { createContext, useContext } from 'react';
import {
  DIFFICULTY_LABELS,
  cn,
  formatMinutes,
  getSafeUrl,
} from '../../../lib/utils';
import { parseYouTubeUrl } from '../../../lib/youtube';
import type { TopicDetail } from '../../../pages/RoadmapDetailPage';

export function StatusIcon({ status }: { status: TopicStatus }) {
  switch (status) {
    case 'COMPLETED':
      return <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />;
    case 'IN_PROGRESS':
      return <Sparkles className="h-4.5 w-4.5 shrink-0 text-blue-600" />;
    case 'ON_HOLD':
      return <PauseCircle className="h-4.5 w-4.5 shrink-0 text-amber-600" />;
    default:
      return <Circle className="h-4.5 w-4.5 shrink-0 text-slate-300" />;
  }
}

export function topicCardBorder(status: TopicStatus) {
  switch (status) {
    case 'COMPLETED':
      return 'border-emerald-400/90 bg-white hover:border-emerald-500 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.22)] dark:border-emerald-500/70 dark:bg-[#0D1A24] dark:shadow-[0_0_26px_-10px_rgba(16,185,129,0.45)]';
    case 'IN_PROGRESS':
      return 'border-amber-400 bg-white hover:border-blue-500 shadow-[0_10px_28px_-8px_rgba(245,158,11,0.25)] dark:border-amber-400/80 dark:bg-[#141726] dark:shadow-[0_0_28px_-10px_rgba(245,158,11,0.4)]';
    case 'ON_HOLD':
      return 'border-dashed border-amber-400/80 bg-amber-50/30 hover:border-amber-500 shadow-soft dark:border-amber-500/50 dark:bg-[#161925]';
    default:
      return 'border-slate-200/90 bg-slate-50/90 hover:border-blue-400 shadow-2xs dark:border-slate-700/75 dark:bg-[#121A2B]/90 dark:hover:border-blue-500/60';
  }
}

export function formatShortDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getTopicProgressPct(topic: TopicDetail): number {
  if (topic.status === 'COMPLETED') return 100;
  if (topic.subtopics && topic.subtopics.length > 0) {
    const done = topic.subtopics.filter((s) => s.completed).length;
    return Math.round((done / topic.subtopics.length) * 100);
  }
  if (topic.estimatedMinutes > 0 && topic.actualMinutes > 0) {
    return Math.min(95, Math.round((topic.actualMinutes / topic.estimatedMinutes) * 100));
  }
  return 0;
}

export function CircularRing({ pct }: { pct: number }) {
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;
  return (
    <svg width="46" height="46" viewBox="0 0 46 46" className="shrink-0" aria-hidden="true">
      <circle
        cx="23"
        cy="23"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="4.5"
        className="text-slate-200 dark:text-slate-700/80"
      />
      <circle
        cx="23"
        cy="23"
        r={r}
        fill="none"
        stroke="#F59E0B"
        strokeWidth="4.5"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 23 23)"
      />
    </svg>
  );
}

export function formatLinkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Open Link';
  }
}

export const OpenYouTubeContext = createContext<
  ((url: string, title?: string) => void) | undefined
>(undefined);

export interface PhasePlaylistLink {
  id: string;
  title: string;
  url: string;
  lang: 'EN' | 'HI' | 'YT';
}

export const PhasePlaylistsContext = createContext<Map<string, PhasePlaylistLink[]>>(new Map());

export function PhasePlaylistTags({
  sectionId,
  className,
}: {
  sectionId: string;
  className?: string;
}) {
  const map = useContext(PhasePlaylistsContext);
  const onOpenYouTube = useContext(OpenYouTubeContext);
  const links = map.get(sectionId);
  if (!links || links.length === 0) return null;

  const first = links[0];
  const count = links.length;
  const label = `${count} YouTube ${count === 1 ? 'video' : 'videos'}`;

  return (
    <div className={cn('inline-flex items-center shrink-0', className)}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (onOpenYouTube) {
            if (document.fullscreenElement) {
              void document.exitFullscreen?.().catch(() => undefined);
            }
            onOpenYouTube(first.url, first.title);
          } else {
            const safe = getSafeUrl(first.url, false);
            if (safe) {
              window.open(safe, '_blank', 'noopener,noreferrer');
            }
          }
        }}
        onKeyDown={(e) => e.stopPropagation()}
        title={`${label} attached — click to play`}
        aria-label={`${label} attached — click to play`}
        className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow-2xs transition hover:bg-red-700 dark:border-red-400/50 dark:bg-red-600/90 dark:hover:bg-red-500"
      >
        <Youtube className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        <span className="tabular-nums">{count}</span>
      </button>
    </div>
  );
}

export function NodeUrlTag({
  url,
  className,
}: {
  url?: string | null;
  className?: string;
}) {
  const onOpenYouTube = useContext(OpenYouTubeContext);
  const safeUrl = getSafeUrl(url, false);
  if (!safeUrl) return null;
  const isYouTube = Boolean(onOpenYouTube && parseYouTubeUrl(safeUrl));
  if (isYouTube && onOpenYouTube) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenYouTube(safeUrl);
        }}
        onKeyDown={(e) => e.stopPropagation()}
        title={`Play in built-in YouTube player: ${safeUrl}`}
        className={cn(
          'inline-flex max-w-[140px] shrink-0 items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 transition-colors hover:border-red-400 hover:bg-red-100 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25',
          className,
        )}
      >
        <Play className="h-2.5 w-2.5 shrink-0 fill-current" aria-hidden="true" />
        <span className="truncate">{formatLinkHost(safeUrl)}</span>
      </button>
    );
  }
  return (
    <a
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      title={safeUrl}
      className={cn(
        'inline-flex max-w-[140px] shrink-0 items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25',
        className,
      )}
    >
      <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{formatLinkHost(safeUrl)}</span>
    </a>
  );
}

export function GraphTopicNodeCard({
  topic,
  nodeTitle,
  nodeDescription,
  nodeUrl,
  nodeDifficulty,
  nodePriority,
  estimatedMinutes,
  labelPrefix,
  width,
  height,
  left,
  top,
  selected = false,
  dimmed = false,
  highlighted = false,
  onHoverChange,
  onOpen,
  onToggleSubtopic,
}: {
  topic: TopicDetail | null;
  nodeTitle: string;
  nodeDescription?: string;
  nodeUrl?: string;
  nodeDifficulty?: string;
  nodePriority?: string;
  estimatedMinutes: number;
  labelPrefix?: string;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
  selected?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
  onHoverChange?: (hovered: boolean) => void;
  onOpen?: () => void;
  onToggleSubtopic?: (topic: TopicDetail, subtopicId: string) => void;
}) {
  const status: TopicStatus = topic?.status || 'NOT_STARTED';
  const pct = topic ? getTopicProgressPct(topic) : 0;
  const completedDate = formatShortDate(topic?.completedAt);
  const actualMins = topic?.actualMinutes ?? 0;
  const estMins = topic?.estimatedMinutes ?? estimatedMinutes;
  const remainingMins = Math.max(0, estMins - actualMins);
  const isInProgress = status === 'IN_PROGRESS';
  const isPositioned = left !== undefined && top !== undefined && width !== undefined;
  const subtopics = topic?.subtopics || [];
  const primaryLink =
    getSafeUrl(nodeUrl, false) ||
    topic?.resources?.map((r) => getSafeUrl(r.url, false)).find(Boolean) ||
    null;
  const isLeetCodeNode = Boolean(primaryLink && /leetcode\.com/i.test(primaryLink));
  const rawDifficulty = (topic?.difficulty || nodeDifficulty || 'BEGINNER').toUpperCase();
  const difficultyBadgeCls =
    rawDifficulty === 'ADVANCED' || rawDifficulty === 'HARD'
      ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
      : rawDifficulty === 'INTERMEDIATE' || rawDifficulty === 'MEDIUM'
        ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';

  return (
    <div
      role={topic ? 'button' : undefined}
      tabIndex={topic ? 0 : undefined}
      aria-label={
        topic
          ? `${topic.title}, ${DIFFICULTY_LABELS[rawDifficulty] || rawDifficulty}, ${status.replace('_', ' ').toLowerCase()}`
          : undefined
      }
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      onClick={() => topic && onOpen?.()}
      onKeyDown={(e) => {
        if (topic && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onOpen?.();
        }
      }}
      style={
        isPositioned
          ? {
              left: `${left}px`,
              top: `${top}px`,
              width: `${width}px`,
              height: height ? `${height}px` : undefined,
            }
          : undefined
      }
      className={cn(
        'flex flex-col justify-between rounded-2xl border-2 p-4 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#060A14]',
        isPositioned ? 'absolute overflow-hidden' : 'h-full',
        topic ? 'cursor-pointer hover:-translate-y-0.5' : '',
        dimmed && 'opacity-45',
        highlighted && 'ring-2 ring-blue-500/75 shadow-[0_0_30px_-6px_rgba(37,99,235,0.45)]',
        selected &&
          !highlighted &&
          'ring-2 ring-violet-500/70 ring-offset-2 dark:ring-offset-[#0D1424]',
        topicCardBorder(status),
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p
                className={cn(
                  'text-[10px] font-bold uppercase tracking-wider',
                  topic?.priority === 'CRITICAL'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isInProgress
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400 dark:text-slate-400',
                )}
              >
                {labelPrefix ? `${labelPrefix} · ` : ''}
                {topic?.priority || nodePriority || DIFFICULTY_LABELS[nodeDifficulty || 'BEGINNER']}
              </p>
              {isLeetCodeNode && (
                <span className="inline-flex items-center rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                  LeetCode
                </span>
              )}
            </div>
            <h5 className="mt-0.5 font-display text-sm font-bold leading-snug text-navy-900 dark:text-white line-clamp-1">
              {topic?.title || nodeTitle}
            </h5>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {formatMinutes(estMins)}
              </span>
              <span
                className={cn(
                  'inline-flex items-center rounded-md border px-1.5 py-0 text-[10px] font-semibold',
                  difficultyBadgeCls,
                )}
              >
                {DIFFICULTY_LABELS[rawDifficulty] || rawDifficulty}
              </span>
            </div>
          </div>

          {status === 'COMPLETED' ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              <span>Completed</span>
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          ) : isInProgress ? (
            <span className="inline-flex shrink-0 items-center text-[10px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              {pct > 0 ? `In Progress (${pct}%)` : 'In Progress'}
            </span>
          ) : status === 'ON_HOLD' ? (
            <span className="inline-flex shrink-0 items-center text-[10px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              On Hold
            </span>
          ) : (
            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              {DIFFICULTY_LABELS[topic?.difficulty || nodeDifficulty || 'BEGINNER']}
            </span>
          )}
        </div>

        {isInProgress ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              {subtopics.length > 0 ? (
                subtopics.slice(0, 3).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (topic && onToggleSubtopic) onToggleSubtopic(topic, st.id);
                    }}
                    className="flex w-full items-center gap-2 text-left text-xs text-slate-700 hover:text-navy-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    {st.completed ? (
                      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] bg-emerald-500 text-white">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    ) : (
                      <span className="h-3.5 w-3.5 shrink-0 rounded-[4px] border border-slate-300 dark:border-slate-600" />
                    )}
                    <span
                      className={cn(
                        'truncate',
                        st.completed && 'text-slate-500 dark:text-slate-400',
                      )}
                    >
                      {st.title}
                    </span>
                  </button>
                ))
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {topic?.description || nodeDescription || 'Currently active milestone'}
                </p>
              )}
            </div>
            <CircularRing pct={pct || 15} />
          </div>
        ) : subtopics.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {subtopics.slice(0, 3).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (topic && onToggleSubtopic) onToggleSubtopic(topic, st.id);
                }}
                className={cn(
                  'inline-flex max-w-[138px] items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-medium transition-colors',
                  st.completed
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-400 dark:border-slate-700 dark:bg-[#192238] dark:text-slate-300 dark:hover:border-blue-500/60',
                )}
                title={st.title}
              >
                <span className="truncate">{st.title}</span>
              </button>
            ))}
            {subtopics.length > 3 && (
              <span className="text-[10px] font-semibold text-slate-400">
                +{subtopics.length - 3}
              </span>
            )}
          </div>
        ) : (
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
              {topic?.description || nodeDescription || 'Open node for notes & quiz'}
            </p>
            <div className="flex shrink-0 gap-0.5" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={cn(
                    'h-2.5 w-2 rounded-[2px]',
                    status === 'COMPLETED' ? 'bg-emerald-400' : 'bg-slate-200 dark:bg-slate-700',
                  )}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {status === 'COMPLETED'
              ? completedDate
                ? `Finished ${completedDate}`
                : 'Completed'
              : isInProgress
                ? remainingMins > 0
                  ? `${formatMinutes(remainingMins)} left`
                  : `${formatMinutes(actualMins)} logged`
                : `${subtopics.length || 0} subtopics`}
          </span>
        </div>

        {topic && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen?.();
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all',
              status === 'COMPLETED'
                ? 'border border-slate-200 bg-white text-navy-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#162033] dark:text-slate-100 dark:hover:bg-slate-800'
                : isInProgress
                  ? 'roadcode-gradient-bg text-white shadow-2xs hover:opacity-95'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-[#192238] dark:text-slate-200 dark:hover:border-blue-500',
            )}
          >
            <span>
              {status === 'COMPLETED'
                ? 'Review Node'
                : isInProgress
                  ? 'Continue Learning'
                  : 'Open Node'}
            </span>
            {isInProgress && <ChevronRight className="h-3 w-3" />}
          </button>
        )}
      </div>
    </div>
  );
}
