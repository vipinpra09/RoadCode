import type { RoadmapAttachmentItem, TopicStatus } from '@roadcode/shared';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  Columns3,
  ExternalLink,
  Flag,
  GitFork,
  Kanban,
  ListChecks,
  ListVideo,
  Maximize2,
  Paperclip,
  PauseCircle,
  Play,
  Sparkles,
  X,
  Youtube,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import {
  DIFFICULTY_LABELS,
  RESOURCE_TYPE_LABELS,
  STATUS_LABELS,
  cn,
  formatMinutes,
  getSafeUrl,
} from '../../lib/utils';
import { parseYouTubeUrl } from '../../lib/youtube';
import { buildYouTubeSearchUrl } from '../../lib/youtube';
import type { RoadmapFull, TopicDetail } from '../../pages/RoadmapDetailPage';
import { Badge, statusBadgeVariant } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog } from '../ui/dialog';
import { Select, Textarea } from '../ui/input';
import { Progress } from '../ui/progress';
import { RoadmapAttachmentsModal } from './RoadmapAttachmentsModal';
import { RoadmapAttachmentViewerPanel } from './RoadmapAttachmentViewerPanel';

type RoadmapViewMode = 'graph' | 'timeline' | 'kanban' | 'list';

function StatusIcon({ status }: { status: TopicStatus }) {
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

function topicCardBorder(status: TopicStatus) {
  switch (status) {
    case 'COMPLETED':
      return 'border-emerald-400/90 bg-white hover:border-emerald-500 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.22)] dark:border-emerald-500/70 dark:bg-[#0D1A24] dark:shadow-[0_0_26px_-10px_rgba(16,185,129,0.45)]';
    case 'IN_PROGRESS':
      return 'border-amber-400 bg-white hover:border-blue-500 shadow-[0_10px_28px_-8px_rgba(245,158,11,0.25)] dark:border-amber-400/80 dark:bg-[#141726] dark:shadow-[0_0_28px_-10px_rgba(245,158,11,0.4)]';
    case 'ON_HOLD':
      return 'border-amber-300 bg-white hover:border-amber-400 shadow-soft dark:border-amber-500/50 dark:bg-[#161925]';
    default:
      return 'border-slate-200/90 bg-slate-50/90 hover:border-blue-400 shadow-2xs dark:border-slate-700/75 dark:bg-[#121A2B]/90 dark:hover:border-blue-500/60';
  }
}

function formatShortDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getTopicProgressPct(topic: TopicDetail): number {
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

function CircularRing({ pct }: { pct: number }) {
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

function formatLinkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Open Link';
  }
}

const OpenYouTubeContext = createContext<((url: string, title?: string) => void) | undefined>(
  undefined,
);

interface PhasePlaylistLink {
  id: string;
  title: string;
  url: string;
  lang: 'EN' | 'HI' | 'YT';
}

const PhasePlaylistsContext = createContext<Map<string, PhasePlaylistLink[]>>(new Map());

function PhasePlaylistTags({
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
            window.open(first.url, '_blank', 'noopener,noreferrer');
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

function NodeUrlTag({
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

function GraphTopicNodeCard({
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
  void nodeUrl;

  return (
    <div
      role={topic ? 'button' : undefined}
      tabIndex={topic ? 0 : undefined}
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
        'flex flex-col justify-between rounded-2xl border-2 p-4 transition-all duration-200',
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
        {/* Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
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
            <h5 className="mt-0.5 font-display text-sm font-bold leading-snug text-navy-900 dark:text-white line-clamp-1">
              {topic?.title || nodeTitle}
            </h5>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {formatMinutes(estMins)}
            </p>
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

        {/* Middle Content: In-Progress checklist + ring, or Subtopics/Blocks */}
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

      {/* Bottom Footer */}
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

export function RoadmapVisualizer({
  roadmap,
  onStatusChange,
  onToggleSubtopic,
  onSaveNotes,
  onStudyTopic,
  onQuizTopic,
  onVideosClick,
  onOpenYouTube,
  onOpenZunoAi,
  savingNotes = false,
  mainMode = 'roadmap',
  onMainModeChange,
  renderYoutubePlayer,
}: {
  roadmap: RoadmapFull;
  onStatusChange: (topicId: string, status: TopicStatus) => void;
  onToggleSubtopic: (topic: TopicDetail, subtopicId: string) => void;
  onSaveNotes: (topicId: string, notes: string) => void;
  onStudyTopic: (topicId: string) => void;
  onQuizTopic: (topicId: string) => void;
  onVideosClick?: () => void;
  onOpenYouTube?: (url: string, title?: string) => void;
  onOpenZunoAi?: () => void;
  savingNotes?: boolean;
  mainMode?: 'roadmap' | 'youtube';
  onMainModeChange?: (mode: 'roadmap' | 'youtube') => void;
  renderYoutubePlayer?: (slots: {
    playlistContainer: HTMLElement | null;
    aiContainer: HTMLElement | null;
  }) => React.ReactNode;
}) {
  const [viewMode, setViewMode] = useState<RoadmapViewMode>('graph');
  const [flowchartStyle, setFlowchartStyle] = useState<
    'roadcode-flow' | 'tree' | 'mindmap' | 'flow' | 'custom'
  >(() => (roadmap.graphData?.nodes?.length ? 'custom' : 'roadcode-flow'));
  const [zoom, setZoom] = useState<number>(1);
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const panRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const roadmapContentId = useId();
  const [isRoadmapCollapsed, setIsRoadmapCollapsed] = useState<boolean>(false);
  const [focusedTopicId, setFocusedTopicId] = useState<string | null>(null);
  const [inspectedTopicId, setInspectedTopicId] = useState<string | null>(null);
  const [expandedListTopicId, setExpandedListTopicId] = useState<string | null>(null);
  const { user } = useAuth();
  const [notesDraft, setNotesDraft] = useState('');
  const [editingNotes, setEditingNotes] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [attachmentsList, setAttachmentsList] = useState<RoadmapAttachmentItem[]>(
    roadmap.attachments ?? [],
  );
  const [viewedAttachment, setViewedAttachment] = useState<RoadmapAttachmentItem | null>(null);
  const [attachmentCount, setAttachmentCount] = useState<number>(
    roadmap.attachments?.length ?? 0,
  );
  const [dockTab, setDockTab] = useState<'attachment' | 'playlist' | 'ai' | null>(null);
  const [dockWide, setDockWide] = useState(false);
  const [playlistSlotEl, setPlaylistSlotEl] = useState<HTMLDivElement | null>(null);
  const [aiSlotEl, setAiSlotEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (viewedAttachment) {
      setDockTab('attachment');
    }
  }, [viewedAttachment]);

  const isDockOpen = Boolean(renderYoutubePlayer ? dockTab : viewedAttachment);

  useEffect(() => {
    const next = roadmap.attachments ?? [];
    setAttachmentsList(next);
    setAttachmentCount(next.length);
  }, [roadmap.id, roadmap.attachments]);

  useEffect(() => {
    setIsRoadmapCollapsed(false);
  }, [roadmap.id]);

  const handleAttachmentsChange = useCallback((items: RoadmapAttachmentItem[]) => {
    setAttachmentsList((prev) => {
      if (
        prev.length === items.length &&
        prev.every((p, idx) => p.id === items[idx]?.id)
      ) {
        return prev;
      }
      return items;
    });
    setViewedAttachment((current) =>
      current && items.some((i) => i.id === current.id) ? current : null,
    );
  }, []);

  const getAttachmentDownloadUrl = useCallback(
    (att: RoadmapAttachmentItem, inline = false) => {
      const basePath =
        roadmap.isOwner || user
          ? `/api/v1/roadmaps/${roadmap.id}/attachments/${att.id}/download`
          : `/api/v1/roadmaps/public/${roadmap.id}/attachments/${att.id}/download`;
      return inline ? `${basePath}?inline=1` : basePath;
    },
    [roadmap.id, roadmap.isOwner, user],
  );

  const handleOpenAttachmentFile = useCallback((att: RoadmapAttachmentItem) => {
    setAttachmentsOpen(false);
    setViewedAttachment(att);
    setIsRoadmapCollapsed(false);
    window.dispatchEvent(
      new CustomEvent('roadcode:sidebar-collapsed', { detail: { collapsed: true } }),
    );
  }, []);

  const handleToggleRoadmapCollapsed = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    }
    setIsRoadmapCollapsed((prev) => !prev);
  }, []);

  const handleVideosClick = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    }
    if (onMainModeChange) {
      setIsRoadmapCollapsed(false);
      onMainModeChange(mainMode === 'youtube' ? 'roadmap' : 'youtube');
      return;
    }
    if (onVideosClick) {
      onVideosClick();
      return;
    }
    const target = document.getElementById('roadmap-videos-section');
    if (target) {
      setIsRoadmapCollapsed((prev) => {
        const next = !prev;
        if (next) {
          requestAnimationFrame(() => {
            (toolbarRef.current ?? target).scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
          });
        }
        return next;
      });
      return;
    }
    window.open(
      buildYouTubeSearchUrl(`${roadmap.title} tutorial`),
      '_blank',
      'noopener,noreferrer',
    );
  }, [mainMode, onMainModeChange, onVideosClick, roadmap.title]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === scrollContainerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const allTopics = (roadmap.sections || []).flatMap((s) => s.topics || []);

  const { sectionUrlMap, phasePlaylistsMap } = useMemo(() => {
    const sMap = new Map<string, string>();
    const pMap = new Map<string, PhasePlaylistLink[]>();
    const raw = roadmap.graphData;

    (roadmap.resources || []).forEach((r) => {
      if (!r.sectionId || !r.url) return;
      const safe = getSafeUrl(r.url, false);
      if (!safe || !parseYouTubeUrl(safe)) return;
      const upperTitle = (r.title || '').toUpperCase();
      const lang: 'EN' | 'HI' | 'YT' =
        upperTitle.startsWith('EN:') || upperTitle.includes('[EN]') || upperTitle.includes('(ENGLISH)')
          ? 'EN'
          : upperTitle.startsWith('HI:') || upperTitle.includes('[HI]') || upperTitle.includes('(HINDI)')
            ? 'HI'
            : 'YT';
      const list = pMap.get(r.sectionId) || [];
      if (!list.some((item) => item.url === safe)) {
        list.push({ id: r.id, title: r.title, url: safe, lang });
        list.sort((a, b) => a.lang.localeCompare(b.lang));
        pMap.set(r.sectionId, list);
      }
    });

    if (raw?.nodes) {
      const secByTitle = new Map(
        roadmap.sections.map((s) => [s.title.trim().toLowerCase(), s.id]),
      );
      raw.nodes.forEach((n) => {
        const safe = getSafeUrl(n.url, false);
        if (!safe || n.kind !== 'PHASE') return;
        const secId = secByTitle.get(n.title.trim().toLowerCase());
        if (secId) sMap.set(secId, safe);
      });
    }

    return { sectionUrlMap: sMap, phasePlaylistsMap: pMap };
  }, [roadmap.graphData, roadmap.resources, roadmap.sections]);
  const inspectedTopic = allTopics.find((t) => t.id === inspectedTopicId) || null;
  const totalEstimatedMinutes = allTopics.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0);
  const totalActualMinutes = allTopics.reduce((sum, t) => sum + (t.actualMinutes || 0), 0);
  const nextMilestone =
    allTopics.find((t) => t.status === 'IN_PROGRESS') ||
    allTopics.find((t) => t.status === 'NOT_STARTED') ||
    null;

  const companionTopic =
    allTopics.find((t) => t.id === focusedTopicId) || nextMilestone || allTopics[0] || null;

  const openInspector = (topic: TopicDetail) => {
    setFocusedTopicId(topic.id);
    setInspectedTopicId(topic.id);
    setNotesDraft(topic.notes || '');
    setEditingNotes(false);
  };

  const phaseStatuses = useMemo(() => {
    let priorPhasePending = false;
    return roadmap.sections.map((section) => {
      const done = section.topics.filter((t) => t.status === 'COMPLETED').length;
      const inProg = section.topics.filter((t) => t.status === 'IN_PROGRESS').length;
      const total = section.topics.length;
      const allDone = total > 0 && done === total;
      const state: 'completed' | 'active' | 'upcoming' = allDone
        ? 'completed'
        : done > 0 || inProg > 0 || !priorPhasePending
          ? 'active'
          : 'upcoming';
      if (!allDone) priorPhasePending = true;
      const totalMinutes = section.topics.reduce((s, t) => s + (t.estimatedMinutes || 0), 0);
      return {
        section,
        done,
        total,
        pct: total === 0 ? 0 : Math.round((done / total) * 100),
        state,
        totalMinutes,
      };
    });
  }, [roadmap.sections]);

  const customGraph = useMemo(() => {
    const raw = roadmap.graphData;
    if (!raw || !raw.nodes || raw.nodes.length === 0) return null;

    const topicById = new Map<string, TopicDetail>();
    roadmap.sections.forEach((s) => s.topics.forEach((t) => topicById.set(t.id, t)));

    const topicNodeMap = raw.topicNodeMap || {};
    const nodeW = 300;
    const nodeH = 148;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = 0;
    let maxY = 0;
    raw.nodes.forEach((n) => {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + nodeW);
      maxY = Math.max(maxY, n.y + nodeH);
    });

    const offsetX = minX < 36 ? 36 - minX : 0;
    const offsetY = minY < 36 ? 36 - minY : 0;

    const nodes = raw.nodes.map((n) => {
      const mappedId = topicNodeMap[n.id];
      const topic =
        (mappedId ? topicById.get(mappedId) : undefined) ||
        allTopics.find((t) => t.title.trim().toLowerCase() === n.title.trim().toLowerCase());
      return {
        ...n,
        x: n.x + offsetX,
        y: n.y + offsetY + 118,
        topic: topic || null,
      };
    });

    return {
      nodes,
      edges: raw.edges || [],
      nodeW,
      nodeH,
      width: Math.max(960, maxX + offsetX + 64),
      height: Math.max(520, maxY + offsetY + 180),
    };
  }, [roadmap.graphData, roadmap.sections, allTopics]);

  // Helper: 90-degree rounded-corner orthogonal bracket (Horizontal Flow image style)
  const orthogonalBracketPath = (sx: number, sy: number, tx: number, ty: number) => {
    if (Math.abs(sy - ty) < 2) {
      return `M ${sx} ${sy} L ${tx} ${ty}`;
    }
    const midX = sx + Math.min(34, Math.max(18, (tx - sx) * 0.45));
    const r = Math.min(10, Math.abs(ty - sy) / 2, Math.abs(tx - midX) / 2, Math.abs(midX - sx) / 2);
    const dy = ty > sy ? 1 : -1;
    return `M ${sx} ${sy} L ${midX - r} ${sy} Q ${midX} ${sy} ${midX} ${sy + dy * r} L ${midX} ${ty - dy * r} Q ${midX} ${ty} ${midX + r} ${ty} L ${tx} ${ty}`;
  };

  // 1) MIND MAP LAYOUT (Bidirectional organic Mind Map from Image 1)
  const mindMapGraph = useMemo(() => {
    const MINDMAP_PALETTES = [
      {
        line: '#FACC15',
        phaseCls:
          'bg-[#FDE047] text-[#1E293B] border-[#EAB308] dark:bg-amber-400 dark:text-[#0F172A] dark:border-amber-300',
        topicCls:
          'bg-[#FEF08A] text-[#1E293B] border-[#FACC15] dark:bg-amber-400/90 dark:text-[#0F172A] dark:border-amber-300',
        subCls:
          'bg-[#FEF9C3] text-[#1E293B] border-[#FDE047] dark:bg-amber-300/25 dark:text-amber-200 dark:border-amber-400/50',
      },
      {
        line: '#2DD4BF',
        phaseCls:
          'bg-[#5EEAD4] text-[#0F172A] border-[#14B8A6] dark:bg-teal-400 dark:text-[#0F172A] dark:border-teal-300',
        topicCls:
          'bg-[#99F6E4] text-[#0F172A] border-[#2DD4BF] dark:bg-teal-400/90 dark:text-[#0F172A] dark:border-teal-300',
        subCls:
          'bg-[#CCFBF1] text-[#0F172A] border-[#5EEAD4] dark:bg-teal-400/20 dark:text-teal-200 dark:border-teal-400/50',
      },
      {
        line: '#F97316',
        phaseCls:
          'bg-[#F97316] text-white border-[#EA580C] dark:bg-orange-500 dark:text-white dark:border-orange-400',
        topicCls:
          'bg-[#FB923C] text-white border-[#F97316] dark:bg-orange-500/90 dark:text-white dark:border-orange-400',
        subCls:
          'bg-[#FFEDD5] text-[#9A3412] border-[#FB923C] dark:bg-orange-500/25 dark:text-orange-200 dark:border-orange-400/50',
      },
      {
        line: '#7C3AED',
        phaseCls:
          'bg-[#7C3AED] text-white border-[#6D28D9] dark:bg-violet-600 dark:text-white dark:border-violet-400',
        topicCls:
          'bg-[#8B5CF6] text-white border-[#7C3AED] dark:bg-violet-500 dark:text-white dark:border-violet-400',
        subCls:
          'bg-[#EDE9FE] text-[#4C1D95] border-[#A78BFA] dark:bg-violet-500/25 dark:text-violet-200 dark:border-violet-400/50',
      },
    ];

    const W = 1780;
    const CX = 890;
    const ROOT_W = 216;
    const ROOT_H = 54;
    const PHASE_W = 178;
    const PHASE_H = 48;
    const TOPIC_W = 188;
    const TOPIC_H = 44;
    const SUB_W = 166;
    const SUB_H = 34;
    const SUB_STEP = 42;
    const TOPIC_GAP = 14;
    const PHASE_GAP = 34;

    interface MindSubNode {
      id: string;
      title: string;
      completed: boolean;
      subtopicId: string;
      parentTopic: TopicDetail;
      x: number;
      y: number;
      paletteIdx: number;
      side: 'left' | 'right';
    }
    interface MindTopicNode {
      id: string;
      topic: TopicDetail;
      labelPrefix: string;
      x: number;
      y: number;
      blockH: number;
      paletteIdx: number;
      side: 'left' | 'right';
      subs: MindSubNode[];
    }
    interface MindPhaseNode {
      id: string;
      title: string;
      phaseLabel: string;
      state: 'completed' | 'active' | 'upcoming';
      done: number;
      total: number;
      x: number;
      y: number;
      blockH: number;
      paletteIdx: number;
      side: 'left' | 'right';
      topics: MindTopicNode[];
    }
    interface MindEdge {
      id: string;
      sourceId: string;
      targetId: string;
      d: string;
      color: string;
      dotted?: boolean;
      label?: string;
      midX?: number;
      midY?: number;
      sx?: number;
      sy?: number;
      tx?: number;
      ty?: number;
    }

    // Build logical branches (if only 1 phase exists, split its topics Left/Right for symmetry)
    const rawBranches: Array<{
      id: string;
      title: string;
      phaseLabel: string;
      state: 'completed' | 'active' | 'upcoming';
      done: number;
      total: number;
      sIdx: number;
      topics: TopicDetail[];
      side: 'left' | 'right';
      paletteIdx: number;
    }> = [];

    if (phaseStatuses.length === 1 && phaseStatuses[0].section.topics.length >= 2) {
      const p = phaseStatuses[0];
      const vis = showCompleted
        ? p.section.topics
        : p.section.topics.filter((t) => t.status !== 'COMPLETED');
      const half = Math.ceil(vis.length / 2);
      rawBranches.push({
        id: `${p.section.id}-L`,
        title: p.section.title,
        phaseLabel: p.section.phaseLabel || 'Phase 1',
        state: p.state,
        done: p.done,
        total: p.total,
        sIdx: 0,
        topics: vis.slice(0, half),
        side: 'left',
        paletteIdx: 0,
      });
      rawBranches.push({
        id: `${p.section.id}-R`,
        title: `${p.section.title} (Cont.)`,
        phaseLabel: p.section.phaseLabel || 'Phase 1',
        state: p.state,
        done: p.done,
        total: p.total,
        sIdx: 0,
        topics: vis.slice(half),
        side: 'right',
        paletteIdx: 1,
      });
    } else {
      const half = Math.ceil(phaseStatuses.length / 2);
      phaseStatuses.forEach((p, sIdx) => {
        const vis = showCompleted
          ? p.section.topics
          : p.section.topics.filter((t) => t.status !== 'COMPLETED');
        rawBranches.push({
          id: p.section.id,
          title: p.section.title,
          phaseLabel: p.section.phaseLabel || `Phase ${sIdx + 1}`,
          state: p.state,
          done: p.done,
          total: p.total,
          sIdx,
          topics: vis,
          side: sIdx < half ? 'left' : 'right',
          paletteIdx: sIdx % MINDMAP_PALETTES.length,
        });
      });
    }

    const measureBranch = (b: (typeof rawBranches)[number]) => {
      const topicBlocks = b.topics.map((t) => {
        const subCount = Math.min(3, t.subtopics?.length || 0);
        return Math.max(54, subCount * SUB_STEP);
      });
      const sumTopics =
        topicBlocks.reduce((acc, h) => acc + h, 0) +
        Math.max(0, topicBlocks.length - 1) * TOPIC_GAP;
      return {
        topicBlocks,
        blockH: Math.max(76, sumTopics),
      };
    };

    const leftBranches = rawBranches.filter((b) => b.side === 'left');
    const rightBranches = rawBranches.filter((b) => b.side === 'right');

    const leftTotalH =
      leftBranches.reduce((acc, b) => acc + measureBranch(b).blockH, 0) +
      Math.max(0, leftBranches.length - 1) * PHASE_GAP;
    const rightTotalH =
      rightBranches.reduce((acc, b) => acc + measureBranch(b).blockH, 0) +
      Math.max(0, rightBranches.length - 1) * PHASE_GAP;

    const H = Math.max(560, leftTotalH + 96, rightTotalH + 96);
    const CY = H / 2;

    const phases: MindPhaseNode[] = [];
    const edges: MindEdge[] = [];
    const topicNodeById = new Map<string, MindTopicNode>();

    const placeSide = (list: typeof rawBranches, totalSideH: number) => {
      let curY = CY - totalSideH / 2;
      list.forEach((b) => {
        const { topicBlocks, blockH } = measureBranch(b);
        const side = b.side;
        const pColor = MINDMAP_PALETTES[b.paletteIdx].line;

        const phaseX = side === 'left' ? CX - ROOT_W / 2 - 92 - PHASE_W : CX + ROOT_W / 2 + 92;
        const phaseY = curY + blockH / 2 - PHASE_H / 2;

        const topicNodes: MindTopicNode[] = [];
        let tCurY = curY;

        b.topics.forEach((t, tIdx) => {
          const tBlockH = topicBlocks[tIdx];
          const topicX = side === 'left' ? phaseX - 78 - TOPIC_W : phaseX + PHASE_W + 78;
          const topicY = tCurY + tBlockH / 2 - TOPIC_H / 2;

          const visSubs = (t.subtopics || []).slice(0, 3);
          const subTotalH = visSubs.length * SUB_STEP - (visSubs.length > 0 ? SUB_STEP - SUB_H : 0);
          let subCurY = topicY + TOPIC_H / 2 - subTotalH / 2;

          const subNodes: MindSubNode[] = visSubs.map((st) => {
            const subX = side === 'left' ? topicX - 64 - SUB_W : topicX + TOPIC_W + 64;
            const subNode: MindSubNode = {
              id: `sub-${st.id}`,
              title: st.title,
              completed: st.completed,
              subtopicId: st.id,
              parentTopic: t,
              x: subX,
              y: subCurY,
              paletteIdx: b.paletteIdx,
              side,
            };

            const tsx = side === 'left' ? topicX : topicX + TOPIC_W;
            const tsy = topicY + TOPIC_H / 2;
            const stx = side === 'left' ? subX + SUB_W : subX;
            const sty = subCurY + SUB_H / 2;
            const smx = (tsx + stx) / 2;
            edges.push({
              id: `e-${t.id}-${st.id}`,
              sourceId: t.id,
              targetId: subNode.id,
              d: `M ${tsx} ${tsy} C ${smx} ${tsy}, ${smx} ${sty}, ${stx} ${sty}`,
              color: pColor,
            });

            subCurY += SUB_STEP;
            return subNode;
          });

          const tNode: MindTopicNode = {
            id: t.id,
            topic: t,
            labelPrefix: `${b.sIdx + 1}.${tIdx + 1}`,
            x: topicX,
            y: topicY,
            blockH: tBlockH,
            paletteIdx: b.paletteIdx,
            side,
            subs: subNodes,
          };
          topicNodes.push(tNode);
          topicNodeById.set(t.id, tNode);

          // Curve: Phase -> Topic
          const psx = side === 'left' ? phaseX : phaseX + PHASE_W;
          const psy = phaseY + PHASE_H / 2;
          const ttx = side === 'left' ? topicX + TOPIC_W : topicX;
          const tty = topicY + TOPIC_H / 2;
          const pmx = (psx + ttx) / 2;
          edges.push({
            id: `e-${b.id}-${t.id}`,
            sourceId: b.id,
            targetId: t.id,
            d: `M ${psx} ${psy} C ${pmx} ${psy}, ${pmx} ${tty}, ${ttx} ${tty}`,
            color: pColor,
          });

          tCurY += tBlockH + TOPIC_GAP;
        });

        const phaseNode: MindPhaseNode = {
          id: b.id,
          title: b.title,
          phaseLabel: b.phaseLabel,
          state: b.state,
          done: b.done,
          total: b.total,
          x: phaseX,
          y: phaseY,
          blockH,
          paletteIdx: b.paletteIdx,
          side,
          topics: topicNodes,
        };
        phases.push(phaseNode);

        // Curve: Root -> Phase
        const rsx = side === 'left' ? CX - ROOT_W / 2 : CX + ROOT_W / 2;
        const rsy = CY;
        const ptx = side === 'left' ? phaseX + PHASE_W : phaseX;
        const pty = phaseY + PHASE_H / 2;
        const rmx = (rsx + ptx) / 2;
        edges.push({
          id: `e-root-${b.id}`,
          sourceId: '__root__',
          targetId: b.id,
          d: `M ${rsx} ${rsy} C ${rmx} ${rsy}, ${rmx} ${pty}, ${ptx} ${pty}`,
          color: pColor,
        });

        curY += blockH + PHASE_GAP;
      });
    };

    placeSide(leftBranches, leftTotalH);
    placeSide(rightBranches, rightTotalH);

    // Dotted "Connection" arcs (from prerequisites OR adjacent cross-phase links, just like Image 1)
    const addConnectionArc = (src: MindTopicNode, tgt: MindTopicNode, label = 'Connection') => {
      const sameLeft = src.side === 'left' && tgt.side === 'left';
      const sameRight = src.side === 'right' && tgt.side === 'right';
      const sx = sameLeft ? src.x : src.x + TOPIC_W;
      const sy = src.y + TOPIC_H / 2;
      const tx = sameLeft ? tgt.x : sameRight ? tgt.x + TOPIC_W : tgt.x;
      const ty = tgt.y + TOPIC_H / 2;
      const offset = sameLeft ? -48 : sameRight ? 48 : 0;
      const qx = (sx + tx) / 2 + offset;
      const qy = (sy + ty) / 2;
      const midX = 0.25 * sx + 0.5 * qx + 0.25 * tx;
      const midY = 0.25 * sy + 0.5 * qy + 0.25 * ty;
      edges.push({
        id: `conn-${src.id}-${tgt.id}`,
        sourceId: src.id,
        targetId: tgt.id,
        d: `M ${sx} ${sy} Q ${qx} ${qy}, ${tx} ${ty}`,
        color: '#64748B',
        dotted: true,
        label,
        midX,
        midY,
        sx,
        sy,
        tx,
        ty,
      });
    };

    const byTitle = new Map<string, MindTopicNode>();
    topicNodeById.forEach((tn) => byTitle.set(tn.topic.title.trim().toLowerCase(), tn));

    let addedCrossArcs = 0;
    topicNodeById.forEach((tgt) => {
      (tgt.topic.prerequisites || []).forEach((pre) => {
        const src = byTitle.get(pre.trim().toLowerCase());
        if (src && src.id !== tgt.id && addedCrossArcs < 4) {
          addConnectionArc(src, tgt);
          addedCrossArcs++;
        }
      });
    });

    if (addedCrossArcs === 0) {
      [leftBranches, rightBranches].forEach((sideList) => {
        for (let i = 0; i < sideList.length - 1; i++) {
          const pA = phases.find((p) => p.id === sideList[i].id);
          const pB = phases.find((p) => p.id === sideList[i + 1].id);
          if (pA && pB && pA.topics.length > 0 && pB.topics.length > 0) {
            addConnectionArc(pA.topics[pA.topics.length - 1], pB.topics[0]);
          }
        }
      });
    }

    return {
      width: W,
      height: H,
      cx: CX,
      cy: CY,
      rootW: ROOT_W,
      rootH: ROOT_H,
      phaseW: PHASE_W,
      phaseH: PHASE_H,
      topicW: TOPIC_W,
      topicH: TOPIC_H,
      subW: SUB_W,
      subH: SUB_H,
      palettes: MINDMAP_PALETTES,
      phases,
      edges,
    };
  }, [phaseStatuses, showCompleted]);

  // 2) HORIZONTAL FLOW GRAPH (Left-to-Right rounded bracket layout from Image 2)
  const horizontalFlowGraph = useMemo(() => {
    const NODE_W = 248;
    const NODE_H = 74;
    const PHASE_W = 224;
    const COL_GAP = 72;
    const ROW_GAP = 22;

    interface HNode {
      id: string;
      kind: 'root' | 'phase' | 'topic';
      title: string;
      subtitle: string;
      x: number;
      y: number;
      w: number;
      h: number;
      active: boolean;
      completed: boolean;
      topic?: TopicDetail;
    }
    interface HEdge {
      id: string;
      sourceId: string;
      targetId: string;
      d: string;
      accent?: 'amber' | 'emerald' | 'default';
      tx: number;
      ty: number;
    }

    const visiblePhases = phaseStatuses.map((p) => ({
      meta: p,
      topics: showCompleted
        ? p.section.topics
        : p.section.topics.filter((t) => t.status !== 'COMPLETED'),
    }));

    const maxStack = Math.max(1, ...visiblePhases.map((p) => p.topics.length));
    const H = Math.max(420, maxStack * (NODE_H + ROW_GAP) + 120);
    const MID_Y = H / 2;

    const nodes: HNode[] = [];
    const edges: HEdge[] = [];

    let curX = 36;
    const rootNode: HNode = {
      id: '__hroot__',
      kind: 'root',
      title: roadmap.title,
      subtitle: `${roadmap.progress.percentage}% complete · ${roadmap.progress.completedTopics}/${roadmap.progress.totalTopics} topics`,
      x: curX,
      y: MID_Y - NODE_H / 2,
      w: 224,
      h: NODE_H,
      active: false,
      completed: roadmap.progress.percentage === 100,
    };
    nodes.push(rootNode);
    let prevOutX = curX + 224;
    let prevOutY = MID_Y;
    curX += 224 + COL_GAP;

    visiblePhases.forEach((p, sIdx) => {
      const pNode: HNode = {
        id: `hphase-${p.meta.section.id}`,
        kind: 'phase',
        title: p.meta.section.phaseLabel || `Phase ${sIdx + 1}`,
        subtitle: `${p.meta.section.title} · ${p.meta.done}/${p.meta.total}`,
        x: curX,
        y: MID_Y - NODE_H / 2,
        w: PHASE_W,
        h: NODE_H,
        active: p.meta.state === 'active',
        completed: p.meta.state === 'completed',
      };
      nodes.push(pNode);

      edges.push({
        id: `he-prev-${pNode.id}`,
        sourceId: nodes[nodes.length - 2].id,
        targetId: pNode.id,
        d: orthogonalBracketPath(prevOutX, prevOutY, pNode.x, MID_Y),
        accent: pNode.completed ? 'emerald' : pNode.active ? 'amber' : 'default',
        tx: pNode.x,
        ty: MID_Y,
      });

      const stackX = curX + PHASE_W + COL_GAP;
      const stackH = p.topics.length * NODE_H + Math.max(0, p.topics.length - 1) * ROW_GAP;
      let tyCursor = MID_Y - stackH / 2;

      p.topics.forEach((t, tIdx) => {
        const tNode: HNode = {
          id: t.id,
          kind: 'topic',
          title: t.title,
          subtitle:
            t.status === 'IN_PROGRESS'
              ? `In Progress · ${formatMinutes(t.estimatedMinutes)}`
              : t.status === 'COMPLETED'
                ? `Completed · ${formatMinutes(t.actualMinutes || t.estimatedMinutes)}`
                : `${sIdx + 1}.${tIdx + 1} · ${formatMinutes(t.estimatedMinutes)}`,
          x: stackX,
          y: tyCursor,
          w: NODE_W,
          h: NODE_H,
          active: t.status === 'IN_PROGRESS',
          completed: t.status === 'COMPLETED',
          topic: t,
        };
        nodes.push(tNode);

        edges.push({
          id: `he-${pNode.id}-${t.id}`,
          sourceId: pNode.id,
          targetId: t.id,
          d: orthogonalBracketPath(pNode.x + PHASE_W, MID_Y, tNode.x, tNode.y + NODE_H / 2),
          accent:
            t.status === 'IN_PROGRESS' ? 'amber' : t.status === 'COMPLETED' ? 'emerald' : 'default',
          tx: tNode.x,
          ty: tNode.y + NODE_H / 2,
        });

        tyCursor += NODE_H + ROW_GAP;
      });

      if (p.topics.length > 0) {
        const anchorTopic =
          nodes.find((n) => n.topic && n.topic.status === 'IN_PROGRESS' && n.x === stackX) ||
          nodes[nodes.length - 1];
        prevOutX = stackX + NODE_W;
        prevOutY = anchorTopic.y + NODE_H / 2;
        curX = stackX + NODE_W + COL_GAP;
      } else {
        prevOutX = curX + PHASE_W;
        prevOutY = MID_Y;
        curX = curX + PHASE_W + COL_GAP;
      }
    });

    return {
      width: Math.max(940, curX + 20),
      height: H,
      nodes,
      edges,
    };
  }, [phaseStatuses, showCompleted, roadmap.title, roadmap.progress]);

  // -1) ROADCODE CLASSIC FLOWCHART STRUCTURE
  const roadcodeFlowGraph = useMemo(() => {
    const W = 1160;
    const CX = W / 2; // 580
    const ROOT_W = 300;
    const ROOT_H = 52;
    const HUB_W = 248;
    const HUB_H = 44;
    const TOPIC_W = 216;
    const TOPIC_H = 44;
    const SUB_W = 168;
    const SUB_H = 30;
    const SUB_GAP = 8;

    const LEFT_TOPIC_X = CX - 108 - TOPIC_W; // 256
    const RIGHT_TOPIC_X = CX + 108; // 688
    const LEFT_SUB_X = LEFT_TOPIC_X - 46 - SUB_W; // 42
    const RIGHT_SUB_X = RIGHT_TOPIC_X + TOPIC_W + 46; // 950

    interface RmSubNode {
      id: string;
      subtopicId: string;
      title: string;
      completed: boolean;
      x: number;
      y: number;
    }

    interface RmTopicNode {
      topic: TopicDetail;
      sIdx: number;
      numIdx: number;
      side: 'left' | 'right';
      x: number;
      y: number;
      subs: RmSubNode[];
    }

    interface RmEdge {
      id: string;
      sourceId: string;
      targetId: string;
      d: string;
      kind: 'spine' | 'branch' | 'sub';
      status: TopicStatus;
      sIdx: number;
    }

    const phases: Array<{
      meta: (typeof phaseStatuses)[number];
      sIdx: number;
      hubY: number;
      topics: RmTopicNode[];
    }> = [];
    const edges: RmEdge[] = [];

    let cursorY = 118; // below root title node

    phaseStatuses.forEach((meta, sIdx) => {
      const hubY = cursorY;
      const hubId = `rmhub-${meta.section.id}`;
      const hubBottomY = hubY + HUB_H;

      if (sIdx === 0) {
        edges.push({
          id: `rm-root-${meta.section.id}`,
          sourceId: '__rmroot__',
          targetId: hubId,
          d: `M ${CX} ${24 + ROOT_H} L ${CX} ${hubY}`,
          kind: 'spine',
          status: meta.state === 'completed' ? 'COMPLETED' : 'IN_PROGRESS',
          sIdx,
        });
      }

      const visible = showCompleted
        ? meta.section.topics
        : meta.section.topics.filter((t) => t.status !== 'COMPLETED');

      const leftTopics = visible.filter((_, i) => i % 2 === 0);
      const rightTopics = visible.filter((_, i) => i % 2 === 1);

      const measureBlockH = (t: TopicDetail) => {
        const subCount = Math.min(4, t.subtopics?.length || 0);
        if (subCount === 0) return TOPIC_H;
        return Math.max(TOPIC_H, subCount * SUB_H + (subCount - 1) * SUB_GAP);
      };

      const placedTopics: RmTopicNode[] = [];

      const placeColumn = (list: TopicDetail[], side: 'left' | 'right', startY: number) => {
        let yCursor = startY;
        list.forEach((topic) => {
          const origIdx = meta.section.topics.findIndex((t) => t.id === topic.id);
          const numIdx = (origIdx >= 0 ? origIdx : 0) + 1;
          const blockH = measureBlockH(topic);
          const topicX = side === 'left' ? LEFT_TOPIC_X : RIGHT_TOPIC_X;
          const topicY = yCursor + blockH / 2 - TOPIC_H / 2;
          const topicCy = topicY + TOPIC_H / 2;

          // Dashed curved/orthogonal branch from central spine to topic node
          const anchorX = side === 'left' ? topicX + TOPIC_W : topicX;
          const ctrlDx = (anchorX - CX) * 0.55;
          const spineAnchorY = Math.max(hubBottomY + 6, topicCy - 18);
          edges.push({
            id: `rm-branch-${topic.id}`,
            sourceId: hubId,
            targetId: topic.id,
            d: `M ${CX} ${spineAnchorY} C ${CX + ctrlDx} ${spineAnchorY}, ${anchorX - ctrlDx * 0.45} ${topicCy}, ${anchorX} ${topicCy}`,
            kind: 'branch',
            status: topic.status,
            sIdx,
          });

          // Outer subtopic leaves
          const visSubs = (Array.isArray(topic.subtopics) ? topic.subtopics : []).slice(0, 4);
          const subTotalH =
            visSubs.length > 0 ? visSubs.length * SUB_H + (visSubs.length - 1) * SUB_GAP : 0;
          let subY = topicCy - subTotalH / 2;
          const subs: RmSubNode[] = visSubs.map((st) => {
            const subX = side === 'left' ? LEFT_SUB_X : RIGHT_SUB_X;
            const sx = side === 'left' ? topicX : topicX + TOPIC_W;
            const tx = side === 'left' ? subX + SUB_W : subX;
            const ty = subY + SUB_H / 2;
            const dx = (tx - sx) * 0.5;
            edges.push({
              id: `rm-sub-${topic.id}-${st.id}`,
              sourceId: topic.id,
              targetId: `rmsub-${st.id}`,
              d: `M ${sx} ${topicCy} C ${sx + dx} ${topicCy}, ${tx - dx} ${ty}, ${tx} ${ty}`,
              kind: 'sub',
              status: st.completed ? 'COMPLETED' : 'NOT_STARTED',
              sIdx,
            });
            const node: RmSubNode = {
              id: `rmsub-${st.id}`,
              subtopicId: st.id,
              title: st.title,
              completed: st.completed,
              x: subX,
              y: subY,
            };
            subY += SUB_H + SUB_GAP;
            return node;
          });

          placedTopics.push({
            topic,
            sIdx,
            numIdx,
            side,
            x: topicX,
            y: topicY,
            subs,
          });

          yCursor += blockH + 20;
        });
        return yCursor;
      };

      const startTopicsY = hubBottomY + 26;
      const leftEndY = placeColumn(leftTopics, 'left', startTopicsY);
      const rightEndY = placeColumn(rightTopics, 'right', startTopicsY + 14);
      const sectionEndY = Math.max(hubBottomY + 34, leftEndY, rightEndY);

      if (placedTopics.length > 0) {
        const lastSpineY = Math.max(...placedTopics.map((t) => t.y + TOPIC_H / 2));
        edges.push({
          id: `rm-spine-in-${meta.section.id}`,
          sourceId: hubId,
          targetId: hubId,
          d: `M ${CX} ${hubBottomY} L ${CX} ${lastSpineY}`,
          kind: 'spine',
          status:
            meta.state === 'completed'
              ? 'COMPLETED'
              : meta.state === 'active'
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
          sIdx,
        });
      }

      phases.push({ meta, sIdx, hubY, topics: placedTopics });

      const nextHubY = sectionEndY + 26;
      if (sIdx < phaseStatuses.length - 1) {
        const nextMeta = phaseStatuses[sIdx + 1];
        const spineStart =
          placedTopics.length > 0
            ? Math.max(...placedTopics.map((t) => t.y + TOPIC_H / 2))
            : hubBottomY;
        edges.push({
          id: `rm-spine-next-${meta.section.id}`,
          sourceId: hubId,
          targetId: `rmhub-${nextMeta.section.id}`,
          d: `M ${CX} ${spineStart} L ${CX} ${nextHubY}`,
          kind: 'spine',
          status:
            nextMeta.state === 'completed'
              ? 'COMPLETED'
              : nextMeta.state === 'active'
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
          sIdx,
        });
      }

      cursorY = nextHubY;
    });

    const maxBottom =
      phases.length === 0
        ? 420
        : Math.max(
            420,
            ...phases.flatMap((p) => [
              p.hubY + HUB_H + 56,
              ...p.topics.flatMap((t) => [
                t.y + TOPIC_H + 48,
                ...t.subs.map((s) => s.y + SUB_H + 40),
              ]),
            ]),
          );

    return {
      width: W,
      height: maxBottom,
      cx: CX,
      rootW: ROOT_W,
      rootH: ROOT_H,
      hubW: HUB_W,
      hubH: HUB_H,
      topicW: TOPIC_W,
      topicH: TOPIC_H,
      subW: SUB_W,
      subH: SUB_H,
      phases,
      edges,
    };
  }, [phaseStatuses, showCompleted]);

  // 0) OPTION 1 — TOP-DOWN ORTHOGONAL ROADMAP TREE (Default Studio Tree)
  const orthogonalTreeGraph = useMemo(() => {
    const W = 1000;
    const CX = 500;
    const NODE_W = 356;
    const NODE_H = 116;
    const LEFT_X = 72; // ends at 428
    const RIGHT_X = 572; // starts at 572
    const HUB_W = 340;
    const HUB_H = 46;
    const ROW_STEP = 148;
    const STAGGER_Y = 34;

    interface TreeTopicPlacement {
      topic: TopicDetail;
      sIdx: number;
      numIdx: number;
      side: 'left' | 'right';
      x: number;
      y: number;
      elbowStartY: number;
    }
    interface TreeEdge {
      id: string;
      sourceId: string;
      targetId: string;
      d: string;
      status: TopicStatus;
      dotX?: number;
      dotY?: number;
      isSpine?: boolean;
    }

    const phases: Array<{
      meta: (typeof phaseStatuses)[number];
      sIdx: number;
      hubY: number;
      topics: TreeTopicPlacement[];
    }> = [];
    const edges: TreeEdge[] = [];

    let cursorY = 128; // below hero pill

    phaseStatuses.forEach((meta, sIdx) => {
      const hubY = cursorY;
      const hubId = `thub-${meta.section.id}`;
      const hubBottomY = hubY + HUB_H;

      // Vertical spine from hero/previous phase down to this Phase Pill
      if (sIdx === 0) {
        edges.push({
          id: `t-hero-${meta.section.id}`,
          sourceId: '__troot__',
          targetId: hubId,
          d: `M ${CX} 88 L ${CX} ${hubY}`,
          status: meta.state === 'completed' ? 'COMPLETED' : 'IN_PROGRESS',
          isSpine: true,
        });
      }

      const visible = showCompleted
        ? meta.section.topics
        : meta.section.topics.filter((t) => t.status !== 'COMPLETED');

      const placedTopics: TreeTopicPlacement[] = [];
      const topicCursorY = hubBottomY + 34;

      visible.forEach((topic, idx) => {
        const origIdx = meta.section.topics.findIndex((t) => t.id === topic.id);
        const numIdx = (origIdx >= 0 ? origIdx : idx) + 1;
        const side: 'left' | 'right' = idx % 2 === 0 ? 'left' : 'right';
        const row = Math.floor(idx / 2);
        const x = side === 'left' ? LEFT_X : RIGHT_X;
        const y = topicCursorY + row * ROW_STEP + (side === 'right' ? STAGGER_Y : 0);
        const cy = y + NODE_H / 2;
        const elbowStartY = Math.max(hubBottomY + 4, cy - 32);
        const cardAnchorX = side === 'left' ? x + NODE_W : x;
        const dx = side === 'left' ? -1 : 1;
        const r = 14;

        placedTopics.push({
          topic,
          sIdx,
          numIdx,
          side,
          x,
          y,
          elbowStartY,
        });

        edges.push({
          id: `tbranch-${topic.id}`,
          sourceId: hubId,
          targetId: topic.id,
          d: `M ${CX} ${elbowStartY} L ${CX} ${cy - r} Q ${CX} ${cy} ${CX + dx * r} ${cy} L ${cardAnchorX} ${cy}`,
          status: topic.status,
          dotX: cardAnchorX,
          dotY: cy,
        });
      });

      const lastTopicBottom =
        placedTopics.length === 0
          ? hubBottomY + 42
          : Math.max(...placedTopics.map((p) => p.y + NODE_H));
      const trunkEndY =
        placedTopics.length === 0
          ? hubBottomY + 26
          : Math.max(...placedTopics.map((p) => p.y + NODE_H / 2)) - 14;

      // Central spine running cleanly through all topic branch forks
      if (placedTopics.length > 0) {
        edges.push({
          id: `tspine-in-${meta.section.id}`,
          sourceId: hubId,
          targetId: hubId,
          d: `M ${CX} ${hubBottomY} L ${CX} ${trunkEndY}`,
          status:
            meta.state === 'completed'
              ? 'COMPLETED'
              : meta.state === 'active'
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
          isSpine: true,
        });
      }

      phases.push({ meta, sIdx, hubY, topics: placedTopics });

      const nextHubY = lastTopicBottom + 48;
      if (sIdx < phaseStatuses.length - 1) {
        const nextMeta = phaseStatuses[sIdx + 1];
        edges.push({
          id: `tspine-link-${meta.section.id}`,
          sourceId: hubId,
          targetId: `thub-${nextMeta.section.id}`,
          d: `M ${CX} ${placedTopics.length > 0 ? trunkEndY : hubBottomY} L ${CX} ${nextHubY}`,
          status:
            nextMeta.state === 'completed'
              ? 'COMPLETED'
              : nextMeta.state === 'active'
                ? 'IN_PROGRESS'
                : 'NOT_STARTED',
          isSpine: true,
        });
      }

      cursorY = nextHubY;
    });

    const maxBottom =
      phases.length === 0
        ? 420
        : Math.max(
            420,
            ...phases.flatMap((p) => [
              p.hubY + HUB_H + 60,
              ...p.topics.map((t) => t.y + NODE_H + 54),
            ]),
          );

    return {
      width: W,
      height: maxBottom,
      cx: CX,
      nodeW: NODE_W,
      nodeH: NODE_H,
      hubW: HUB_W,
      hubH: HUB_H,
      phases,
      edges,
    };
  }, [phaseStatuses, showCompleted]);

  // Connected nodes lookup for hover dependency highlighting
  const connectedToHover = useMemo(() => {
    const ids = new Set<string>();
    if (!hoveredId) return ids;
    ids.add(hoveredId);
    const activeEdges =
      flowchartStyle === 'custom' && customGraph
        ? customGraph.edges.map((e) => ({ sourceId: e.source, targetId: e.target }))
        : flowchartStyle === 'roadcode-flow'
          ? roadcodeFlowGraph.edges
          : flowchartStyle === 'flow'
            ? horizontalFlowGraph.edges
            : flowchartStyle === 'mindmap'
              ? mindMapGraph.edges
              : orthogonalTreeGraph.edges;
    activeEdges.forEach((e) => {
      if (e.sourceId === hoveredId) ids.add(e.targetId);
      if (e.targetId === hoveredId) ids.add(e.sourceId);
    });
    return ids;
  }, [
    hoveredId,
    flowchartStyle,
    customGraph,
    roadcodeFlowGraph.edges,
    horizontalFlowGraph.edges,
    mindMapGraph.edges,
    orthogonalTreeGraph.edges,
  ]);

  const viewTabs: Array<{ id: RoadmapViewMode; label: string; icon: typeof GitFork }> = [
    { id: 'graph', label: 'Visual Flowchart', icon: GitFork },
    { id: 'timeline', label: 'Phase Columns', icon: Columns3 },
    { id: 'kanban', label: 'Status Board', icon: Kanban },
    { id: 'list', label: 'Detailed List', icon: ListChecks },
  ];

  return (
    <OpenYouTubeContext.Provider value={onOpenYouTube}>
    <PhasePlaylistsContext.Provider value={phasePlaylistsMap}>
    <div className={isRoadmapCollapsed ? 'space-y-0' : 'space-y-6'}>
      {/* View Switcher Bar (shrinks to a compact strip when Videos is active) */}
      <div
        ref={toolbarRef}
        className={cn(
          'scroll-mt-24 flex flex-wrap items-center justify-between rounded-2xl border border-slate-200 bg-white shadow-2xs transition-all dark:border-slate-800 dark:bg-[#0F172A]',
          isRoadmapCollapsed ? 'gap-2 px-3 py-2' : 'gap-3 p-3',
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {viewTabs.map((tab) => {
            const Icon = tab.icon;
            const active = !isRoadmapCollapsed && mainMode === 'roadmap' && viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                title={tab.label}
                aria-label={tab.label}
                onClick={() => {
                  onMainModeChange?.('roadmap');
                  setViewMode(tab.id);
                  setIsRoadmapCollapsed(false);
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl text-xs font-semibold transition-all',
                  isRoadmapCollapsed ? 'px-2.5 py-1.5' : 'px-3.5 py-2',
                  active
                    ? 'roadcode-gradient-bg text-white shadow-soft'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className={cn(isRoadmapCollapsed && 'hidden sm:inline')}>
                  {tab.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            title="Attachment"
            aria-label="Attachment"
            onClick={() => setAttachmentsOpen(true)}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 transition-all hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-blue-950/40 dark:hover:text-blue-300',
              isRoadmapCollapsed ? 'px-2.5 py-1.5' : 'px-3.5 py-2',
            )}
          >
            <Paperclip className="h-3.5 w-3.5 shrink-0" />
            <span className={cn(isRoadmapCollapsed && 'hidden sm:inline')}>Attachment</span>
            {attachmentCount > 0 && (
              <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {attachmentCount}
              </span>
            )}
          </button>

          {renderYoutubePlayer ? (
            <>
              <button
                type="button"
                aria-pressed={mainMode === 'youtube'}
                onClick={handleVideosClick}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl border text-xs font-semibold transition-all',
                  mainMode === 'youtube'
                    ? 'border-red-600 bg-red-600 text-white shadow-2xs ring-2 ring-red-500/30'
                    : 'border-red-200 bg-red-50/70 text-red-700 hover:border-red-300 hover:bg-red-100/80 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-300',
                  isRoadmapCollapsed ? 'px-2.5 py-1.5' : 'px-3.5 py-2',
                )}
              >
                {mainMode === 'youtube' ? (
                  <>
                    <GitFork className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className={cn(isRoadmapCollapsed && 'hidden sm:inline')}>Roadmap</span>
                  </>
                ) : (
                  <>
                    <Youtube className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className={cn(isRoadmapCollapsed && 'hidden sm:inline')}>YouTube</span>
                  </>
                )}
              </button>

              <button
                type="button"
                aria-pressed={dockTab === 'playlist'}
                onClick={() => {
                  setIsRoadmapCollapsed(false);
                  setDockTab((prev) => (prev === 'playlist' ? null : 'playlist'));
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl border text-xs font-semibold transition-all',
                  dockTab === 'playlist'
                    ? 'border-red-600 bg-red-600 text-white shadow-2xs'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-red-300 hover:bg-red-50/70 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-red-500/50 dark:hover:bg-red-950/40 dark:hover:text-red-300',
                  isRoadmapCollapsed ? 'px-2.5 py-1.5' : 'px-3.5 py-2',
                )}
              >
                <ListVideo className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className={cn(isRoadmapCollapsed && 'hidden sm:inline')}>Playlist</span>
              </button>

              <button
                type="button"
                aria-pressed={dockTab === 'ai'}
                onClick={() => {
                  setIsRoadmapCollapsed(false);
                  setDockTab((prev) => (prev === 'ai' ? null : 'ai'));
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl border text-xs font-semibold transition-all',
                  dockTab === 'ai'
                    ? 'border-violet-600 bg-violet-600 text-white shadow-2xs'
                    : 'border-violet-200 bg-violet-50/70 text-violet-700 hover:border-violet-300 hover:bg-violet-100/80 dark:border-violet-500/30 dark:bg-violet-950/40 dark:text-violet-300 dark:hover:border-violet-400/50',
                  isRoadmapCollapsed ? 'px-2.5 py-1.5' : 'px-3.5 py-2',
                )}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className={cn(isRoadmapCollapsed && 'hidden sm:inline')}>Zuno AI</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-pressed={isRoadmapCollapsed}
              onClick={handleVideosClick}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border border-red-600 bg-red-600 text-xs font-semibold text-white shadow-2xs transition-all hover:border-red-700 hover:bg-red-700 active:scale-[0.98] dark:border-red-500 dark:bg-red-600 dark:hover:border-red-400 dark:hover:bg-red-500',
                isRoadmapCollapsed
                  ? 'px-3 py-1.5 ring-2 ring-red-500/30 dark:ring-red-400/30'
                  : 'px-3.5 py-2',
              )}
            >
              <Youtube className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Videos</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleRoadmapCollapsed}
            aria-expanded={!isRoadmapCollapsed}
            aria-controls={roadmapContentId}
            aria-label={isRoadmapCollapsed ? 'Expand roadmap' : 'Collapse roadmap'}
            title={isRoadmapCollapsed ? 'Expand roadmap' : 'Collapse roadmap'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold transition-all',
              isRoadmapCollapsed
                ? 'border-blue-300 bg-blue-50/70 px-2.5 py-1.5 text-blue-700 hover:bg-blue-100/80 dark:border-blue-500/50 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/70'
                : 'border-slate-200 bg-slate-50 px-3.5 py-2 text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-blue-950/40 dark:hover:text-blue-300',
            )}
          >
            {isRoadmapCollapsed ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isRoadmapCollapsed ? 'Expand Roadmap' : 'Collapse Roadmap'}
            </span>
          </button>
        </div>

        {isRoadmapCollapsed ? (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="hidden items-center gap-1.5 font-medium md:inline-flex">
              <span className="font-semibold text-navy-900 dark:text-slate-100">
                {roadmap.progress.completedTopics}/{roadmap.progress.totalTopics}
              </span>
              <span>topics</span>
              <span className="text-slate-300 dark:text-slate-700">&middot;</span>
              <span className="font-semibold text-navy-900 dark:text-slate-100">
                {roadmap.progress.percentage}%
              </span>
            </span>
          </div>
        ) : (
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 px-1">
          {mainMode === 'roadmap' && viewMode === 'graph' && (
            <>
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setFlowchartStyle('roadcode-flow');
                    setZoom(0.95);
                  }}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                    flowchartStyle === 'roadcode-flow'
                      ? 'bg-white text-navy-900 shadow-2xs dark:bg-[#0F172A] dark:text-white'
                      : 'text-slate-500 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                  )}
                >
                  Roadcode Flow
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlowchartStyle('tree');
                    setZoom(1);
                  }}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                    flowchartStyle === 'tree'
                      ? 'bg-white text-navy-900 shadow-2xs dark:bg-[#0F172A] dark:text-white'
                      : 'text-slate-500 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                  )}
                >
                  Roadmap Tree
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlowchartStyle('mindmap');
                    setZoom(0.85);
                  }}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                    flowchartStyle === 'mindmap'
                      ? 'bg-white text-navy-900 shadow-2xs dark:bg-[#0F172A] dark:text-white'
                      : 'text-slate-500 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                  )}
                >
                  Mind Map
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlowchartStyle('flow');
                    setZoom(0.95);
                  }}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                    flowchartStyle === 'flow'
                      ? 'bg-white text-navy-900 shadow-2xs dark:bg-[#0F172A] dark:text-white'
                      : 'text-slate-500 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                  )}
                >
                  Flow Graph
                </button>
                {customGraph && (
                  <button
                    type="button"
                    onClick={() => {
                      setFlowchartStyle('custom');
                      setZoom(1);
                    }}
                    className={cn(
                      'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                      flowchartStyle === 'custom'
                        ? 'bg-white text-navy-900 shadow-2xs dark:bg-[#0F172A] dark:text-white'
                        : 'text-slate-500 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                    )}
                  >
                    Arrow Graph
                  </button>
                )}
              </div>

              {nextMilestone && (
                <div className="hidden lg:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-1.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                  <Flag className="h-3.5 w-3.5 text-blue-600" />
                  <span className="font-medium text-slate-500 dark:text-slate-400">
                    Next Milestone:
                  </span>
                  <span className="max-w-[180px] truncate font-semibold text-navy-900 dark:text-white">
                    {nextMilestone.title}
                  </span>
                </div>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={showCompleted}
                onClick={() => setShowCompleted((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <span
                  className={cn(
                    'flex h-4 w-7 items-center rounded-full p-0.5 transition-colors',
                    showCompleted ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600',
                  )}
                >
                  <span
                    className={cn(
                      'h-3 w-3 rounded-full bg-white shadow-2xs transition-transform',
                      showCompleted ? 'translate-x-3' : 'translate-x-0',
                    )}
                  />
                </span>
                <span>Show Completed</span>
              </button>
            </>
          )}
        </div>
        )}
      </div>

      {!isRoadmapCollapsed && (
      <div
        id={roadmapContentId}
        className={cn(
          isDockOpen
            ? 'grid grid-cols-1 items-start gap-4 lg:grid-cols-12'
            : 'block',
        )}
      >
        <div
          className={cn(
            'min-w-0',
            isDockOpen && (dockWide ? 'lg:col-span-6' : 'lg:col-span-7'),
          )}
        >
          {renderYoutubePlayer && (
            <div className={mainMode === 'youtube' ? 'block' : 'hidden'}>
              {renderYoutubePlayer({
                playlistContainer: playlistSlotEl,
                aiContainer: aiSlotEl,
              })}
            </div>
          )}
          <div className={mainMode === 'roadmap' ? 'block' : 'hidden'}>
      {/* 1. FULL-WIDTH INTERACTIVE 2D NODE-AND-EDGE CANVAS */}
      {viewMode === 'graph' && (
        <div className="relative w-full">
          <div
            ref={scrollContainerRef}
            onPointerDown={(e) => {
              const target = e.target as HTMLElement;
              if (target.closest('button, a, input, textarea, select, [role="button"]')) {
                return;
              }
              const el = scrollContainerRef.current;
              if (!el) return;
              panRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                scrollLeft: el.scrollLeft,
                scrollTop: el.scrollTop,
              };
              setIsPanning(true);
            }}
            onPointerMove={(e) => {
              if (!panRef.current.active || !scrollContainerRef.current) return;
              const dx = e.clientX - panRef.current.startX;
              const dy = e.clientY - panRef.current.startY;
              scrollContainerRef.current.scrollLeft = panRef.current.scrollLeft - dx;
              scrollContainerRef.current.scrollTop = panRef.current.scrollTop - dy;
            }}
            onPointerUp={() => {
              panRef.current.active = false;
              setIsPanning(false);
            }}
            onPointerLeave={() => {
              panRef.current.active = false;
              setIsPanning(false);
            }}
            className={cn(
              'w-full rounded-3xl border border-slate-200/90 p-4 sm:p-5 dark:border-slate-800/80 md:h-[72vh] md:min-h-[620px] md:overflow-auto md:select-none fullscreen:h-screen fullscreen:min-h-0 fullscreen:overflow-auto fullscreen:rounded-none',
              flowchartStyle === 'flow'
                ? 'bg-slate-50/90 dark:bg-[#161412]'
                : flowchartStyle === 'tree' || flowchartStyle === 'roadcode-flow'
                  ? 'roadcode-dot-canvas'
                  : 'bg-white dark:bg-[#090E1B]',
              isPanning ? 'cursor-grabbing' : 'md:cursor-grab',
            )}
          >
            {flowchartStyle === 'custom' && customGraph ? (
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${customGraph.width * zoom}px`,
                      height: `${customGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${customGraph.width}px`,
                        height: `${customGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      <div
                        style={{
                          left: `${Math.max(24, customGraph.width / 2 - 260)}px`,
                          top: '8px',
                          width: '520px',
                        }}
                        className="absolute rounded-2xl border border-indigo-400/50 bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-violet-600/10 px-5 py-3.5 shadow-soft backdrop-blur-xs dark:border-violet-500/40 dark:from-blue-600/20 dark:via-indigo-600/20 dark:to-violet-600/20"
                      >
                        <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 truncate">
                          Learning Roadmap &bull; {roadmap.title}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                          {roadmap.progress.percentage}% Complete &bull;{' '}
                          {roadmap.progress.completedTopics} / {roadmap.progress.totalTopics} Topics
                          {totalEstimatedMinutes > 0
                            ? ` • ${formatMinutes(totalActualMinutes)} / ${formatMinutes(totalEstimatedMinutes)}`
                            : ''}
                        </p>
                      </div>

                      <svg
                        width={customGraph.width}
                        height={customGraph.height}
                        viewBox={`0 0 ${customGraph.width} ${customGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        <defs>
                          <filter id="zunoCustomGlow" x="-20%" y="-20%" width="140%" height="140%">
                            <feGaussianBlur stdDeviation="3.5" result="blur" />
                            <feMerge>
                              <feMergeNode in="blur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>
                          <marker
                            id="zuno-view-arrow-completed"
                            viewBox="0 0 10 10"
                            refX="8"
                            refY="5"
                            markerWidth="7"
                            markerHeight="7"
                            orient="auto-start-reverse"
                          >
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#10B981" />
                          </marker>
                          <marker
                            id="zuno-view-arrow-progress"
                            viewBox="0 0 10 10"
                            refX="8"
                            refY="5"
                            markerWidth="7"
                            markerHeight="7"
                            orient="auto-start-reverse"
                          >
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F59E0B" />
                          </marker>
                          <marker
                            id="zuno-view-arrow-hold"
                            viewBox="0 0 10 10"
                            refX="8"
                            refY="5"
                            markerWidth="7"
                            markerHeight="7"
                            orient="auto-start-reverse"
                          >
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#F59E0B" />
                          </marker>
                          <marker
                            id="zuno-view-arrow-default"
                            viewBox="0 0 10 10"
                            refX="8"
                            refY="5"
                            markerWidth="7"
                            markerHeight="7"
                            orient="auto-start-reverse"
                          >
                            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#64748B" />
                          </marker>
                        </defs>

                        {customGraph.edges.map((edge) => {
                          const src = customGraph.nodes.find((n) => n.id === edge.source);
                          const tgt = customGraph.nodes.find((n) => n.id === edge.target);
                          if (!src || !tgt) return null;
                          if (
                            !showCompleted &&
                            (src.topic?.status === 'COMPLETED' || tgt.topic?.status === 'COMPLETED')
                          ) {
                            return null;
                          }

                          const sx = src.x + customGraph.nodeW;
                          const sy = src.y + customGraph.nodeH / 2;
                          const tx = tgt.x;
                          const ty = tgt.y + customGraph.nodeH / 2;
                          const dx = Math.max(48, Math.abs(tx - sx) * 0.45);
                          const pathD = `M ${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}`;

                          const tgtStatus = tgt.topic?.status;
                          const isIncident =
                            hoveredId !== null &&
                            (edge.source === hoveredId || edge.target === hoveredId);
                          const stroke =
                            tgtStatus === 'COMPLETED'
                              ? '#10B981'
                              : tgtStatus === 'IN_PROGRESS' || tgtStatus === 'ON_HOLD'
                                ? '#F59E0B'
                                : '#64748B';
                          const markerId =
                            tgtStatus === 'COMPLETED'
                              ? 'zuno-view-arrow-completed'
                              : tgtStatus === 'IN_PROGRESS'
                                ? 'zuno-view-arrow-progress'
                                : tgtStatus === 'ON_HOLD'
                                  ? 'zuno-view-arrow-hold'
                                  : 'zuno-view-arrow-default';

                          return (
                            <g
                              key={edge.id}
                              style={{
                                opacity: hoveredId && !isIncident ? 0.22 : 1,
                                transition: 'opacity 180ms ease',
                              }}
                              filter={isIncident ? 'url(#zunoCustomGlow)' : undefined}
                            >
                              <path
                                d={pathD}
                                stroke={stroke}
                                strokeWidth={isIncident ? '3.4' : '2.6'}
                                fill="none"
                                className={
                                  tgtStatus === 'IN_PROGRESS' ? 'roadcode-flow-pulse' : undefined
                                }
                                markerEnd={`url(#${markerId})`}
                              />
                              {edge.label && (
                                <text
                                  x={(sx + tx) / 2}
                                  y={(sy + ty) / 2 - 8}
                                  textAnchor="middle"
                                  className="fill-slate-500 dark:fill-slate-300 text-[10px] font-semibold"
                                >
                                  {edge.label}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {customGraph.nodes.map((node) => {
                        const topic = node.topic;
                        if (node.kind === 'PHASE') {
                          const safePhaseUrl = getSafeUrl(node.url, false);
                          return (
                            <div
                              key={node.id}
                              onMouseEnter={() => setHoveredId(node.id)}
                              onMouseLeave={() => setHoveredId(null)}
                              style={{
                                left: `${node.x}px`,
                                top: `${node.y}px`,
                                width: `${customGraph.nodeW}px`,
                                minHeight: '112px',
                              }}
                              className="absolute rounded-2xl border border-slate-200 bg-white p-4 text-navy-900 shadow-elevated dark:border-slate-700/80 dark:bg-[#0D1424] dark:text-white"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                                  Phase Node
                                </span>
                                {safePhaseUrl && (
                                  <a
                                    href={safePhaseUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title={safePhaseUrl}
                                    className="inline-flex max-w-[140px] items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-500/25"
                                  >
                                    <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                    <span className="truncate">{formatLinkHost(safePhaseUrl)}</span>
                                  </a>
                                )}
                              </div>
                              <h4 className="mt-2 font-display text-sm font-bold line-clamp-1">
                                {node.title}
                              </h4>
                              {node.description && (
                                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-300 line-clamp-2">
                                  {node.description}
                                </p>
                              )}
                            </div>
                          );
                        }

                        if (!showCompleted && topic?.status === 'COMPLETED') return null;

                        return (
                          <GraphTopicNodeCard
                            key={node.id}
                            topic={topic}
                            nodeTitle={node.title}
                            nodeDescription={node.description}
                            nodeDifficulty={node.difficulty}
                            nodePriority={node.priority}
                            estimatedMinutes={node.estimatedMinutes ?? 60}
                            width={customGraph.nodeW}
                            left={node.x}
                            top={node.y}
                            selected={topic?.id === companionTopic?.id}
                            dimmed={hoveredId !== null && !connectedToHover.has(node.id)}
                            highlighted={hoveredId !== null && connectedToHover.has(node.id)}
                            onHoverChange={(h) => setHoveredId(h ? node.id : null)}
                            onOpen={topic ? () => openInspector(topic) : undefined}
                            onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Custom List */}
                <div className="space-y-4 md:hidden">
                  {roadmap.sections.map((section, sIdx) => (
                    <div key={section.id} className="space-y-2.5">
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-[#0D1424]">
                        <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          {section.phaseLabel || `Phase ${sIdx + 1}`}
                        </span>
                        <h4 className="mt-1 font-display text-base font-bold text-navy-900 dark:text-white">
                          {section.title}
                        </h4>
                        <PhasePlaylistTags sectionId={section.id} className="mt-2" />
                      </div>
                      <div className="space-y-2.5 pl-3 border-l-2 border-indigo-400/60">
                        {section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic) => (
                            <GraphTopicNodeCard
                              key={topic.id}
                              topic={topic}
                              nodeTitle={topic.title}
                              estimatedMinutes={topic.estimatedMinutes}
                              onOpen={() => openInspector(topic)}
                              onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : flowchartStyle === 'roadcode-flow' ? (
              /* ROADCODE CLASSIC VISUAL FLOWCHART STRUCTURE*/
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${roadcodeFlowGraph.width * zoom}px`,
                      height: `${roadcodeFlowGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${roadcodeFlowGraph.width}px`,
                        height: `${roadcodeFlowGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      <svg
                        width={roadcodeFlowGraph.width}
                        height={roadcodeFlowGraph.height}
                        viewBox={`0 0 ${roadcodeFlowGraph.width} ${roadcodeFlowGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        {roadcodeFlowGraph.edges.map((edge) => {
                          const isIncident =
                            hoveredId !== null &&
                            (edge.sourceId === hoveredId || edge.targetId === hoveredId);
                          const isDone = edge.status === 'COMPLETED';
                          const isActive = edge.status === 'IN_PROGRESS';
                          const phaseLineColors = [
                            '#2563EB',
                            '#0D9488',
                            '#0284C7',
                            '#7C3AED',
                            '#EA580C',
                          ];
                          const phaseColor = phaseLineColors[edge.sIdx % phaseLineColors.length];
                          const stroke = isDone ? '#10B981' : isActive ? '#2563EB' : phaseColor;

                          return (
                            <path
                              key={edge.id}
                              d={edge.d}
                              fill="none"
                              stroke={stroke}
                              strokeWidth={
                                isIncident
                                  ? 2.8
                                  : edge.kind === 'spine'
                                    ? 2.8
                                    : edge.kind === 'branch'
                                      ? 2.1
                                      : 1.6
                              }
                              strokeLinecap="round"
                              strokeDasharray={
                                edge.kind === 'spine'
                                  ? undefined
                                  : edge.kind === 'branch'
                                    ? '6 4'
                                    : '3 3'
                              }
                              style={{
                                opacity: hoveredId ? (isIncident ? 1 : 0.25) : 0.9,
                                transition: 'opacity 180ms ease',
                              }}
                              className={
                                isActive && edge.kind === 'branch' ? 'roadcode-flow-pulse' : undefined
                              }
                            />
                          );
                        })}
                      </svg>

                      {/* Root Roadmap Title Box */}
                      <div
                        style={{
                          left: `${roadcodeFlowGraph.cx - roadcodeFlowGraph.rootW / 2}px`,
                          top: '24px',
                          width: `${roadcodeFlowGraph.rootW}px`,
                          height: `${roadcodeFlowGraph.rootH}px`,
                        }}
                        className="absolute flex items-center justify-between gap-2 rounded-[5px] border-2 border-[#000000] bg-[#FDFF88] px-4 text-[#000000] shadow-[2px_2px_0_0_#000000] dark:border-amber-300/80 dark:bg-[#FDE047] dark:text-[#0F172A]"
                      >
                        <span className="font-display text-sm font-extrabold truncate">
                          {roadmap.title}
                        </span>
                        <span className="shrink-0 rounded-md border border-[#0F172A]/20 bg-white/80 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#0F172A] dark:border-amber-400/40 dark:bg-[#0F172A]/80 dark:text-amber-200">
                          {roadmap.progress.percentage}%
                        </span>
                      </div>

                      {/* Phase Milestone Spine Boxes + Left/Right Topic Nodes + Outer Subtopic Leaves */}
                      {roadcodeFlowGraph.phases.map((phase) => {
                        const hubId = `rmhub-${phase.meta.section.id}`;
                        const isUpcoming = phase.meta.state === 'upcoming';
                        const isPhaseDone = phase.meta.state === 'completed';
                        const phaseColorSets = [
                          {
                            hub: 'border-[#0F172A] bg-[#FEF08A] text-[#0F172A] shadow-[2px_2px_0_0_#0F172A] dark:border-amber-300/80 dark:bg-amber-400/25 dark:text-amber-100',
                            topic:
                              'bg-[#FEF08A] text-[#0F172A] hover:bg-[#FDE047] dark:border-amber-300/80 dark:bg-amber-400/20 dark:text-amber-100',
                            sub: 'bg-[#FEF9C3] text-[#0F172A] hover:bg-[#FEF08A] dark:border-amber-200/70 dark:bg-amber-400/15 dark:text-amber-100',
                          },
                          {
                            hub: 'border-[#0F172A] bg-[#99F6E4] text-[#0F172A] shadow-[2px_2px_0_0_#0F172A] dark:border-teal-300/80 dark:bg-teal-500/25 dark:text-teal-100',
                            topic:
                              'bg-[#99F6E4] text-[#0F172A] hover:bg-[#5EEAD4] dark:border-teal-300/80 dark:bg-teal-500/20 dark:text-teal-100',
                            sub: 'bg-[#CCFBF1] text-[#0F172A] hover:bg-[#99F6E4] dark:border-teal-200/70 dark:bg-teal-500/15 dark:text-teal-100',
                          },
                          {
                            hub: 'border-[#0F172A] bg-[#BAE6FD] text-[#0F172A] shadow-[2px_2px_0_0_#0F172A] dark:border-sky-300/80 dark:bg-sky-500/25 dark:text-sky-100',
                            topic:
                              'bg-[#BAE6FD] text-[#0F172A] hover:bg-[#7DD3FC] dark:border-sky-300/80 dark:bg-sky-500/20 dark:text-sky-100',
                            sub: 'bg-[#E0F2FE] text-[#0F172A] hover:bg-[#BAE6FD] dark:border-sky-200/70 dark:bg-sky-500/15 dark:text-sky-100',
                          },
                          {
                            hub: 'border-[#0F172A] bg-[#DDD6FE] text-[#0F172A] shadow-[2px_2px_0_0_#0F172A] dark:border-violet-300/80 dark:bg-violet-500/25 dark:text-violet-100',
                            topic:
                              'bg-[#DDD6FE] text-[#0F172A] hover:bg-[#C4B5FD] dark:border-violet-300/80 dark:bg-violet-500/20 dark:text-violet-100',
                            sub: 'bg-[#EDE9FE] text-[#0F172A] hover:bg-[#DDD6FE] dark:border-violet-200/70 dark:bg-violet-500/15 dark:text-violet-100',
                          },
                          {
                            hub: 'border-[#0F172A] bg-[#FED7AA] text-[#0F172A] shadow-[2px_2px_0_0_#0F172A] dark:border-orange-300/80 dark:bg-orange-500/25 dark:text-orange-100',
                            topic:
                              'bg-[#FED7AA] text-[#0F172A] hover:bg-[#FDBA74] dark:border-orange-300/80 dark:bg-orange-500/20 dark:text-orange-100',
                            sub: 'bg-[#FFEDD5] text-[#0F172A] hover:bg-[#FED7AA] dark:border-orange-200/70 dark:bg-orange-500/15 dark:text-orange-100',
                          },
                        ];
                        const pPalette = phaseColorSets[phase.sIdx % phaseColorSets.length];

                        return (
                          <div key={phase.meta.section.id}>
                            {/* Central Phase Milestone Node */}
                            <div
                              onMouseEnter={() => setHoveredId(hubId)}
                              onMouseLeave={() => setHoveredId(null)}
                              style={{
                                left: `${roadcodeFlowGraph.cx - roadcodeFlowGraph.hubW / 2}px`,
                                top: `${phase.hubY}px`,
                                width: `${roadcodeFlowGraph.hubW}px`,
                                height: `${roadcodeFlowGraph.hubH}px`,
                              }}
                              className={cn(
                                'absolute flex items-center justify-between gap-2 rounded-[5px] border-2 px-3.5 transition-opacity',
                                isPhaseDone
                                  ? 'border-emerald-600 bg-emerald-100 text-emerald-950 dark:border-emerald-400/80 dark:bg-emerald-500/20 dark:text-emerald-100'
                                  : isUpcoming
                                    ? 'border-[#0F172A] bg-white text-[#0F172A] dark:border-slate-600 dark:bg-[#11192C] dark:text-slate-200'
                                    : pPalette.hub,
                                hoveredId !== null && !connectedToHover.has(hubId) && 'opacity-35',
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="shrink-0 rounded bg-[#0F172A]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase dark:bg-white/10">
                                  {phase.meta.section.phaseLabel || `P${phase.sIdx + 1}`}
                                </span>
                                <span className="truncate font-display text-xs font-bold">
                                  {phase.meta.section.title}
                                </span>
                                <PhasePlaylistTags sectionId={phase.meta.section.id} />
                              </div>
                              <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums opacity-80">
                                {phase.meta.done}/{phase.meta.total}
                              </span>
                            </div>

                            {/* Branching Topic Nodes & Outer Subtopic Leaves */}
                            {phase.topics.map((tp) => {
                              const status = tp.topic.status;
                              const isDone = status === 'COMPLETED';
                              const isActive = status === 'IN_PROGRESS';
                              const isHold = status === 'ON_HOLD';
                              const dimmed =
                                hoveredId !== null && !connectedToHover.has(tp.topic.id);

                              const nextStatus: TopicStatus = isDone
                                ? 'NOT_STARTED'
                                : isActive
                                  ? 'COMPLETED'
                                  : 'IN_PROGRESS';

                              return (
                                <div key={tp.topic.id}>
                                  {/* Topic Node Box */}
                                  <div
                                    role="button"
                                    tabIndex={0}
                                    onMouseEnter={() => setHoveredId(tp.topic.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                    onClick={() => openInspector(tp.topic)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        openInspector(tp.topic);
                                      }
                                    }}
                                    style={{
                                      left: `${tp.x}px`,
                                      top: `${tp.y}px`,
                                      width: `${roadcodeFlowGraph.topicW}px`,
                                      height: `${roadcodeFlowGraph.topicH}px`,
                                    }}
                                    className={cn(
                                      'group absolute flex cursor-pointer items-center justify-between gap-2 rounded-[5px] border-2 border-[#000000] px-3 transition-[transform,box-shadow,opacity] duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                                      dimmed && 'opacity-35',
                                      tp.topic.id === companionTopic?.id &&
                                        'ring-2 ring-[#874efe] ring-offset-2 dark:ring-offset-[#080D1A]',
                                      isDone
                                        ? 'border-emerald-600 bg-emerald-100 text-emerald-950 dark:border-emerald-500/80 dark:bg-emerald-500/20 dark:text-emerald-100'
                                        : isActive
                                          ? 'bg-[#DBEAFE] text-[#0F172A] ring-2 ring-[#2B78E4] dark:border-blue-400 dark:bg-blue-500/25 dark:text-blue-100'
                                          : isHold
                                            ? 'bg-[#FDE68A] text-[#0F172A] dark:border-amber-400/80 dark:bg-amber-500/20 dark:text-amber-100'
                                            : pPalette.topic,
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'truncate text-xs font-semibold',
                                        isDone && 'line-through decoration-emerald-600/60',
                                      )}
                                    >
                                      {tp.topic.title}
                                    </span>

                                    {roadmap.isOwner ? (
                                      <button
                                        type="button"
                                        aria-label={`Cycle status for ${tp.topic.title}`}
                                        title="Click to cycle status"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onStatusChange(tp.topic.id, nextStatus);
                                        }}
                                        className={cn(
                                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                                          isDone
                                            ? 'border-emerald-600 bg-emerald-600 text-white'
                                            : isActive
                                              ? 'border-blue-600 bg-blue-600 text-white'
                                              : isHold
                                                ? 'border-amber-500 bg-amber-500 text-white'
                                                : 'border-slate-300 bg-white text-transparent hover:border-blue-500 dark:border-slate-600 dark:bg-slate-800',
                                        )}
                                      >
                                        <Check className="h-3 w-3" aria-hidden="true" />
                                      </button>
                                    ) : (
                                      <StatusIcon status={status} />
                                    )}
                                  </div>

                                  {/* Outer Subtopic Leaf Boxes */}
                                  {tp.subs.map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onMouseEnter={() => setHoveredId(st.id)}
                                      onMouseLeave={() => setHoveredId(null)}
                                      onClick={() => {
                                        if (roadmap.isOwner) {
                                          onToggleSubtopic(tp.topic, st.subtopicId);
                                        } else {
                                          openInspector(tp.topic);
                                        }
                                      }}
                                      style={{
                                        left: `${st.x}px`,
                                        top: `${st.y}px`,
                                        width: `${roadcodeFlowGraph.subW}px`,
                                        height: `${roadcodeFlowGraph.subH}px`,
                                      }}
                                      title={st.title}
                                      className={cn(
                                        'absolute flex items-center justify-between gap-1.5 rounded-[5px] border-2 border-[#000000] px-2.5 text-left text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                                        hoveredId !== null &&
                                          !connectedToHover.has(st.id) &&
                                          'opacity-35',
                                        st.completed
                                          ? 'border-emerald-600 bg-emerald-100 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-500/20 dark:text-emerald-200'
                                          : pPalette.sub,
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          'truncate',
                                          st.completed && 'line-through opacity-80',
                                        )}
                                      >
                                        {st.title}
                                      </span>
                                      <span
                                        className={cn(
                                          'h-2 w-2 shrink-0 rounded-full',
                                          st.completed
                                            ? 'bg-emerald-500'
                                            : 'bg-slate-300 dark:bg-slate-600',
                                        )}
                                      />
                                    </button>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Roadcode Flow Spine */}
                <div className="space-y-4 md:hidden">
                  {phaseStatuses.map((phase, sIdx) => (
                    <div key={phase.section.id} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-[#0F172A] bg-[#FEF08A] px-3.5 py-2.5 text-[#0F172A] dark:border-blue-400/70 dark:bg-blue-500/20 dark:text-blue-100">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold">
                            {phase.section.phaseLabel || `P${sIdx + 1}`}: {phase.section.title}
                          </span>
                          <PhasePlaylistTags sectionId={phase.section.id} />
                        </div>
                        <span className="font-mono text-xs font-bold tabular-nums shrink-0">
                          {phase.done}/{phase.total}
                        </span>
                      </div>
                      <div className="ml-3 space-y-2 border-l-2 border-blue-500/70 pl-3">
                        {phase.section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic) => (
                            <button
                              key={topic.id}
                              type="button"
                              onClick={() => openInspector(topic)}
                              className="flex w-full items-center justify-between gap-2 rounded-lg border-2 border-slate-300 bg-white px-3 py-2 text-left text-xs font-semibold text-navy-900 dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-100"
                            >
                              <span className="truncate">{topic.title}</span>
                              <StatusIcon status={topic.status} />
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : flowchartStyle === 'tree' ? (
              /* OPTION 1 — TOP-DOWN ORTHOGONAL ROADMAP TREE (Day & Night Studio UI) */
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${orthogonalTreeGraph.width * zoom}px`,
                      height: `${orthogonalTreeGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${orthogonalTreeGraph.width}px`,
                        height: `${orthogonalTreeGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      {/* Orthogonal Spine & 90° Rounded Elbow Connectors */}
                      <svg
                        width={orthogonalTreeGraph.width}
                        height={orthogonalTreeGraph.height}
                        viewBox={`0 0 ${orthogonalTreeGraph.width} ${orthogonalTreeGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id="roadcodeTreeActive" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#2563EB" />
                            <stop offset="100%" stopColor="#7C3AED" />
                          </linearGradient>
                        </defs>

                        {orthogonalTreeGraph.edges.map((edge) => {
                          const isIncident =
                            hoveredId !== null &&
                            (edge.sourceId === hoveredId || edge.targetId === hoveredId);
                          const isCompleted = edge.status === 'COMPLETED';
                          const isInProgress = edge.status === 'IN_PROGRESS';
                          const isOnHold = edge.status === 'ON_HOLD';

                          const stroke = isCompleted
                            ? '#10B981'
                            : isInProgress
                              ? 'url(#roadcodeTreeActive)'
                              : isOnHold
                                ? '#F59E0B'
                                : 'currentColor';

                          return (
                            <g
                              key={edge.id}
                              style={{
                                opacity: hoveredId ? (isIncident ? 1 : 0.25) : 0.92,
                                transition: 'opacity 180ms ease',
                              }}
                            >
                              <path
                                d={edge.d}
                                stroke={stroke}
                                strokeWidth={isIncident ? 3.2 : edge.isSpine ? 2.6 : 2.3}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeDasharray={
                                  edge.status === 'NOT_STARTED' && !edge.isSpine ? '5 4' : undefined
                                }
                                fill="none"
                                className={cn(
                                  !isCompleted &&
                                    !isInProgress &&
                                    !isOnHold &&
                                    'text-slate-300 dark:text-slate-700',
                                  isInProgress && !edge.isSpine && 'roadcode-flow-pulse',
                                )}
                              />
                              {edge.dotX !== undefined && edge.dotY !== undefined && (
                                <circle
                                  cx={edge.dotX}
                                  cy={edge.dotY}
                                  r="4.2"
                                  fill={
                                    isCompleted
                                      ? '#10B981'
                                      : isInProgress
                                        ? '#2563EB'
                                        : isOnHold
                                          ? '#F59E0B'
                                          : '#94A3B8'
                                  }
                                />
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {/* Hero Root Pill */}
                      <div
                        style={{
                          left: `${orthogonalTreeGraph.cx - 240}px`,
                          top: '18px',
                          width: '480px',
                          height: '70px',
                        }}
                        className="absolute flex flex-col justify-center rounded-full bg-[#0F172A] px-7 text-white shadow-elevated dark:border dark:border-indigo-500/40 dark:bg-[#111B33]"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-display text-sm font-extrabold truncate">
                            {roadmap.title}
                          </span>
                          <span className="shrink-0 rounded-full bg-blue-600/25 border border-blue-400/40 px-2.5 py-0.5 text-[11px] font-bold text-blue-200">
                            {roadmap.progress.percentage}%
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-blue-400 to-violet-400 transition-all duration-500"
                              style={{ width: `${roadmap.progress.percentage}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-medium text-slate-300 shrink-0">
                            {roadmap.progress.completedTopics}/{roadmap.progress.totalTopics} topics
                          </span>
                        </div>
                      </div>

                      {/* Phase Hub Pills & Symmetrical Milestone Cards */}
                      {orthogonalTreeGraph.phases.map((phase) => {
                        const hubId = `thub-${phase.meta.section.id}`;
                        const isUpcoming = phase.meta.state === 'upcoming';
                        return (
                          <div key={phase.meta.section.id}>
                            <div
                              onMouseEnter={() => setHoveredId(hubId)}
                              onMouseLeave={() => setHoveredId(null)}
                              style={{
                                left: `${orthogonalTreeGraph.cx - orthogonalTreeGraph.hubW / 2}px`,
                                top: `${phase.hubY}px`,
                                width: `${orthogonalTreeGraph.hubW}px`,
                                height: `${orthogonalTreeGraph.hubH}px`,
                              }}
                              className={cn(
                                'absolute flex items-center justify-between gap-2 rounded-full border px-5 shadow-soft transition-all',
                                isUpcoming
                                  ? 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#11192C] dark:text-slate-300'
                                  : 'border-[#0F172A] bg-[#0F172A] text-white dark:border-indigo-500/40 dark:bg-[#16213E]',
                                hoveredId !== null && !connectedToHover.has(hubId) && 'opacity-40',
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={cn(
                                    'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0',
                                    isUpcoming
                                      ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                      : 'bg-blue-600 text-white',
                                  )}
                                >
                                  {phase.meta.section.phaseLabel || `Phase ${phase.sIdx + 1}`}
                                </span>
                                <span className="font-display text-xs font-bold truncate">
                                  {phase.meta.section.title}
                                </span>
                                <PhasePlaylistTags sectionId={phase.meta.section.id} />
                                <NodeUrlTag url={sectionUrlMap.get(phase.meta.section.id)} />
                              </div>
                              <span
                                className={cn(
                                  'text-[11px] font-semibold shrink-0',
                                  phase.meta.state === 'completed'
                                    ? 'text-emerald-400'
                                    : isUpcoming
                                      ? 'text-slate-400'
                                      : 'text-blue-200',
                                )}
                              >
                                {phase.meta.done}/{phase.meta.total}
                              </span>
                            </div>

                            {phase.topics.map((tp) => {
                              const status = tp.topic.status;
                              const pct = getTopicProgressPct(tp.topic);
                              const isCompleted = status === 'COMPLETED';
                              const isInProgress = status === 'IN_PROGRESS';
                              const isOnHold = status === 'ON_HOLD';
                              const dimmed =
                                hoveredId !== null && !connectedToHover.has(tp.topic.id);

                              const cardBody = (
                                <div
                                  className={cn(
                                    'flex h-full flex-col justify-between p-3.5',
                                    isInProgress && 'rounded-[14px] bg-white dark:bg-[#11192E]',
                                  )}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <StatusIcon status={status} />
                                      <div className="min-w-0">
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                          {phase.sIdx + 1}.{tp.numIdx} &bull; {tp.topic.priority}
                                        </p>
                                        <h5
                                          className={cn(
                                            'mt-0.5 font-display text-xs font-bold leading-snug line-clamp-1',
                                            status === 'NOT_STARTED'
                                              ? 'text-slate-700 dark:text-slate-300'
                                              : 'text-navy-900 dark:text-white',
                                          )}
                                        >
                                          {tp.topic.title}
                                        </h5>
                                      </div>
                                    </div>

                                    {isCompleted ? (
                                      <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                                        Done
                                      </span>
                                    ) : isInProgress ? (
                                      <span className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/20 dark:text-blue-300">
                                        {pct > 0 ? `${pct}%` : 'Active'}
                                      </span>
                                    ) : isOnHold ? (
                                      <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                                        Hold
                                      </span>
                                    ) : (
                                      <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                                        {formatMinutes(tp.topic.estimatedMinutes)}
                                      </span>
                                    )}
                                  </div>

                                  {isInProgress ? (
                                    <div className="space-y-1.5">
                                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                        <div
                                          className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-300"
                                          style={{ width: `${Math.max(pct, 12)}%` }}
                                        />
                                      </div>
                                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                        <span>
                                          {tp.topic.subtopics.length > 0
                                            ? `${tp.topic.subtopics.filter((s) => s.completed).length}/${tp.topic.subtopics.length} subtopics`
                                            : formatMinutes(tp.topic.estimatedMinutes)}
                                        </span>
                                        <span className="font-semibold text-blue-600 dark:text-blue-400">
                                          Inspect &rarr;
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                      <span className="truncate">
                                        {tp.topic.subtopics.length > 0
                                          ? `${tp.topic.subtopics.filter((s) => s.completed).length}/${tp.topic.subtopics.length} subtopics`
                                          : tp.topic.description || 'Click to open notes & quiz'}
                                      </span>
                                      <span className="shrink-0 font-semibold text-slate-600 dark:text-slate-300">
                                        {formatMinutes(tp.topic.estimatedMinutes)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );

                              return (
                                <div
                                  key={tp.topic.id}
                                  role="button"
                                  tabIndex={0}
                                  onMouseEnter={() => setHoveredId(tp.topic.id)}
                                  onMouseLeave={() => setHoveredId(null)}
                                  onClick={() => openInspector(tp.topic)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      openInspector(tp.topic);
                                    }
                                  }}
                                  style={{
                                    left: `${tp.x}px`,
                                    top: `${tp.y}px`,
                                    width: `${orthogonalTreeGraph.nodeW}px`,
                                    height: `${orthogonalTreeGraph.nodeH}px`,
                                  }}
                                  className={cn(
                                    'absolute cursor-pointer rounded-2xl transition-all hover:-translate-y-0.5',
                                    dimmed && 'opacity-40',
                                    tp.topic.id === companionTopic?.id &&
                                      'ring-2 ring-violet-500/70 ring-offset-2 dark:ring-offset-[#080D1A]',
                                    isInProgress
                                      ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-600 p-[2px] shadow-[0_10px_28px_-8px_rgba(37,99,235,0.32)]'
                                      : isCompleted
                                        ? 'border-2 border-emerald-400/90 bg-white shadow-soft dark:border-emerald-500/70 dark:bg-[#0D1A24]'
                                        : isOnHold
                                          ? 'border-2 border-amber-300 bg-white dark:border-amber-500/60 dark:bg-[#161925]'
                                          : 'border border-slate-200 bg-white/95 shadow-2xs hover:border-blue-400 dark:border-slate-700/80 dark:bg-[#111827]/95 dark:hover:border-blue-500/60',
                                  )}
                                >
                                  {cardBody}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Orthogonal Tree Spine */}
                <div className="space-y-5 md:hidden">
                  {phaseStatuses.map((phase, sIdx) => (
                    <div key={phase.section.id} className="space-y-2.5">
                      <div className="rounded-2xl bg-[#0F172A] p-4 text-white">
                        <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                          {phase.section.phaseLabel || `Phase ${sIdx + 1}`}
                        </span>
                        <h4 className="mt-1 font-display text-base font-bold">
                          {phase.section.title}
                        </h4>
                        <PhasePlaylistTags sectionId={phase.section.id} className="mt-2" />
                      </div>
                      <div className="ml-3 border-l-2 border-blue-400/70 pl-3 space-y-2.5">
                        {phase.section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic, idx) => (
                            <GraphTopicNodeCard
                              key={topic.id}
                              topic={topic}
                              nodeTitle={topic.title}
                              estimatedMinutes={topic.estimatedMinutes}
                              labelPrefix={`${sIdx + 1}.${idx + 1}`}
                              selected={topic.id === companionTopic?.id}
                              onOpen={() => openInspector(topic)}
                              onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : flowchartStyle === 'flow' ? (
              /* LEFT-TO-RIGHT HORIZONTAL ORTHOGONAL FLOW (Image 2 Style) */
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${horizontalFlowGraph.width * zoom}px`,
                      height: `${horizontalFlowGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${horizontalFlowGraph.width}px`,
                        height: `${horizontalFlowGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      <svg
                        width={horizontalFlowGraph.width}
                        height={horizontalFlowGraph.height}
                        viewBox={`0 0 ${horizontalFlowGraph.width} ${horizontalFlowGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        {horizontalFlowGraph.edges.map((edge) => {
                          const isIncident =
                            hoveredId !== null &&
                            (edge.sourceId === hoveredId || edge.targetId === hoveredId);
                          const stroke =
                            edge.accent === 'emerald'
                              ? '#10B981'
                              : edge.accent === 'amber'
                                ? '#94A3B8'
                                : '#64748B';
                          return (
                            <g
                              key={edge.id}
                              style={{
                                opacity: hoveredId ? (isIncident ? 1 : 0.25) : 0.72,
                                transition: 'opacity 180ms ease',
                              }}
                            >
                              <path
                                d={edge.d}
                                stroke={stroke}
                                strokeWidth={isIncident ? 2.4 : 1.75}
                                fill="none"
                              />
                              {edge.accent === 'amber' && (
                                <circle cx={edge.tx - 2} cy={edge.ty} r="3.5" fill="#F97316" />
                              )}
                            </g>
                          );
                        })}
                      </svg>

                      {horizontalFlowGraph.nodes.map((node) => {
                        const topic = node.topic;
                        const isHighlight = node.kind === 'topic' && node.active;
                        return (
                          <div
                            key={node.id}
                            role={topic ? 'button' : undefined}
                            tabIndex={topic ? 0 : undefined}
                            onMouseEnter={() => setHoveredId(node.id)}
                            onMouseLeave={() => setHoveredId(null)}
                            onClick={() => topic && openInspector(topic)}
                            onKeyDown={(e) => {
                              if (topic && (e.key === 'Enter' || e.key === ' ')) {
                                e.preventDefault();
                                openInspector(topic);
                              }
                            }}
                            style={{
                              left: `${node.x}px`,
                              top: `${node.y}px`,
                              width: `${node.w}px`,
                              height: `${node.h}px`,
                            }}
                            className={cn(
                              'absolute flex flex-col justify-center rounded-xl border px-4 py-3 transition-all',
                              topic ? 'cursor-pointer hover:-translate-y-0.5' : '',
                              hoveredId !== null && !connectedToHover.has(node.id) && 'opacity-40',
                              isHighlight
                                ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-elevated dark:border-white dark:bg-white dark:text-[#111827]'
                                : node.completed
                                  ? 'border-emerald-300 bg-white text-navy-900 dark:border-emerald-500/40 dark:bg-[#1A1C1A] dark:text-white'
                                  : 'border-slate-200 bg-white text-navy-900 shadow-2xs dark:border-white/15 dark:bg-[#191816] dark:text-white',
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-display text-sm font-bold truncate">
                                {node.title}
                              </p>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {node.completed && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                                )}
                              </div>
                            </div>
                            <p
                              className={cn(
                                'mt-0.5 text-xs truncate',
                                isHighlight
                                  ? 'text-slate-300 dark:text-slate-600'
                                  : 'text-slate-500 dark:text-slate-400',
                              )}
                            >
                              {node.subtitle}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Horizontal Flow fallback */}
                <div className="space-y-4 md:hidden">
                  {phaseStatuses.map((phase, sIdx) => (
                    <div key={phase.section.id} className="space-y-2">
                      <div className="rounded-xl border border-white/15 bg-[#191816] p-3 text-white">
                        <p className="text-xs font-bold uppercase text-amber-400">
                          {phase.section.phaseLabel || `Phase ${sIdx + 1}`}
                        </p>
                        <p className="text-sm font-bold">{phase.section.title}</p>
                        <PhasePlaylistTags sectionId={phase.section.id} className="mt-2" />
                      </div>
                      <div className="ml-3 space-y-2 border-l border-slate-500/40 pl-3">
                        {phase.section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic) => (
                            <button
                              key={topic.id}
                              type="button"
                              onClick={() => openInspector(topic)}
                              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-left dark:border-white/15 dark:bg-[#191816]"
                            >
                              <p className="text-sm font-bold text-navy-900 dark:text-white">
                                {topic.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {STATUS_LABELS[topic.status]} ·{' '}
                                {formatMinutes(topic.estimatedMinutes)}
                              </p>
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              /* BIDIRECTIONAL ORGANIC MIND MAP (Image 1 Style - Default) */
              <>
                <div className="hidden md:block">
                  <div
                    className="mx-auto origin-top transition-transform duration-150"
                    style={{
                      width: `${mindMapGraph.width * zoom}px`,
                      height: `${mindMapGraph.height * zoom}px`,
                    }}
                  >
                    <div
                      className="relative"
                      style={{
                        width: `${mindMapGraph.width}px`,
                        height: `${mindMapGraph.height}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      {/* Curved Mind Map Branches & Dotted "Connection" Arcs */}
                      <svg
                        width={mindMapGraph.width}
                        height={mindMapGraph.height}
                        viewBox={`0 0 ${mindMapGraph.width} ${mindMapGraph.height}`}
                        className="pointer-events-none absolute inset-0"
                        aria-hidden="true"
                      >
                        {mindMapGraph.edges.map((edge) => {
                          const isIncident =
                            hoveredId !== null &&
                            (edge.sourceId === hoveredId || edge.targetId === hoveredId);

                          if (edge.dotted) {
                            return (
                              <g
                                key={edge.id}
                                style={{
                                  opacity: hoveredId ? (isIncident ? 1 : 0.25) : 0.9,
                                  transition: 'opacity 180ms ease',
                                }}
                              >
                                <path
                                  d={edge.d}
                                  stroke="currentColor"
                                  strokeWidth="2.4"
                                  strokeDasharray="2 6"
                                  strokeLinecap="round"
                                  fill="none"
                                  className="text-[#1B2A3B] dark:text-slate-400"
                                />
                                {edge.sx !== undefined && edge.sy !== undefined && (
                                  <circle
                                    cx={edge.sx}
                                    cy={edge.sy}
                                    r="3.5"
                                    className="fill-[#1B2A3B] dark:fill-slate-400"
                                  />
                                )}
                                {edge.tx !== undefined && edge.ty !== undefined && (
                                  <circle
                                    cx={edge.tx}
                                    cy={edge.ty}
                                    r="3.5"
                                    className="fill-[#1B2A3B] dark:fill-slate-400"
                                  />
                                )}
                                {edge.label &&
                                  edge.midX !== undefined &&
                                  edge.midY !== undefined && (
                                    <g>
                                      <rect
                                        x={edge.midX - 38}
                                        y={edge.midY - 10}
                                        width="76"
                                        height="20"
                                        rx="10"
                                        className="fill-white dark:fill-[#090E1B]"
                                      />
                                      <text
                                        x={edge.midX}
                                        y={edge.midY + 3.5}
                                        textAnchor="middle"
                                        className="fill-[#1B2A3B] dark:fill-slate-200 text-[11px] font-bold"
                                      >
                                        {edge.label}
                                      </text>
                                    </g>
                                  )}
                              </g>
                            );
                          }

                          return (
                            <path
                              key={edge.id}
                              d={edge.d}
                              stroke={edge.color}
                              strokeWidth={isIncident ? 4 : 3}
                              strokeLinecap="round"
                              fill="none"
                              style={{
                                opacity: hoveredId ? (isIncident ? 1 : 0.2) : 0.92,
                                transition: 'opacity 180ms ease, stroke-width 180ms ease',
                              }}
                            />
                          );
                        })}
                      </svg>

                      {/* Center Root Pill Node */}
                      <div
                        style={{
                          left: `${mindMapGraph.cx - mindMapGraph.rootW / 2}px`,
                          top: `${mindMapGraph.cy - mindMapGraph.rootH / 2}px`,
                          width: `${mindMapGraph.rootW}px`,
                          height: `${mindMapGraph.rootH}px`,
                        }}
                        className="absolute flex flex-col items-center justify-center rounded-full bg-[#1B2A3B] px-5 text-white shadow-elevated dark:border dark:border-slate-700 dark:bg-[#0F172A]"
                      >
                        <span className="font-display text-sm font-extrabold truncate max-w-full">
                          {roadmap.title}
                        </span>
                        <span className="text-[10px] font-medium text-blue-200">
                          {roadmap.progress.percentage}% &bull; {roadmap.progress.completedTopics}/
                          {roadmap.progress.totalTopics} Topics
                        </span>
                      </div>

                      {/* Phase, Topic & Leaf Subtopic Pills */}
                      {mindMapGraph.phases.map((phase) => {
                        const palette = mindMapGraph.palettes[phase.paletteIdx];
                        return (
                          <div key={phase.id}>
                            {/* Layer 1: Phase Pill */}
                            <div
                              onMouseEnter={() => setHoveredId(phase.id)}
                              onMouseLeave={() => setHoveredId(null)}
                              style={{
                                left: `${phase.x}px`,
                                top: `${phase.y}px`,
                                width: `${mindMapGraph.phaseW}px`,
                                height: `${mindMapGraph.phaseH}px`,
                              }}
                              className={cn(
                                'absolute flex flex-col items-center justify-center rounded-full border px-4 shadow-soft transition-all',
                                palette.phaseCls,
                                hoveredId !== null &&
                                  !connectedToHover.has(phase.id) &&
                                  'opacity-35',
                              )}
                            >
                              <span className="font-display text-xs font-extrabold truncate max-w-full">
                                {phase.title}
                              </span>
                              <span className="text-[10px] opacity-80">
                                {phase.phaseLabel} · {phase.done}/{phase.total}
                              </span>
                            </div>

                            {/* Layer 2: Topic Pills */}
                            {phase.topics.map((tp) => {
                              const status = tp.topic.status;
                              return (
                                <div key={tp.id}>
                                  <button
                                    type="button"
                                    onMouseEnter={() => setHoveredId(tp.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                    onClick={() => openInspector(tp.topic)}
                                    style={{
                                      left: `${tp.x}px`,
                                      top: `${tp.y}px`,
                                      width: `${mindMapGraph.topicW}px`,
                                      height: `${mindMapGraph.topicH}px`,
                                    }}
                                    className={cn(
                                      'absolute flex items-center justify-between gap-2 rounded-full border px-3.5 text-left shadow-soft transition-all hover:scale-[1.03]',
                                      palette.topicCls,
                                      hoveredId !== null &&
                                        !connectedToHover.has(tp.id) &&
                                        'opacity-35',
                                      tp.id === companionTopic?.id &&
                                        'ring-2 ring-[#1B2A3B] ring-offset-2 dark:ring-white dark:ring-offset-[#090E1B]',
                                    )}
                                  >
                                    <span className="truncate text-xs font-bold">
                                      {tp.labelPrefix} {tp.topic.title}
                                    </span>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      {status === 'COMPLETED' ? (
                                        <Check className="h-3.5 w-3.5 shrink-0 stroke-[3]" />
                                      ) : status === 'IN_PROGRESS' ? (
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-white ring-2 ring-current animate-pulse" />
                                      ) : null}
                                    </div>
                                  </button>

                                  {/* Layer 3: Subtopic Leaf Pills */}
                                  {tp.subs.map((st) => (
                                    <button
                                      key={st.id}
                                      type="button"
                                      onMouseEnter={() => setHoveredId(st.id)}
                                      onMouseLeave={() => setHoveredId(null)}
                                      onClick={() => {
                                        if (roadmap.isOwner) {
                                          onToggleSubtopic(st.parentTopic, st.subtopicId);
                                        } else {
                                          openInspector(st.parentTopic);
                                        }
                                      }}
                                      style={{
                                        left: `${st.x}px`,
                                        top: `${st.y}px`,
                                        width: `${mindMapGraph.subW}px`,
                                        height: `${mindMapGraph.subH}px`,
                                      }}
                                      className={cn(
                                        'absolute flex items-center justify-between gap-1.5 rounded-full border px-3 text-left text-[11px] font-semibold transition-all hover:scale-[1.03]',
                                        palette.subCls,
                                        hoveredId !== null &&
                                          !connectedToHover.has(st.id) &&
                                          'opacity-35',
                                      )}
                                      title={st.title}
                                    >
                                      <span
                                        className={cn(
                                          'truncate',
                                          st.completed && 'line-through opacity-75',
                                        )}
                                      >
                                        {st.title}
                                      </span>
                                      {st.completed && (
                                        <Check className="h-3 w-3 shrink-0 stroke-[2.5]" />
                                      )}
                                    </button>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Mobile Responsive Mind Map Spine */}
                <div className="space-y-5 md:hidden">
                  {phaseStatuses.map((phase, sIdx) => (
                    <div key={phase.section.id} className="space-y-2.5">
                      <div className="rounded-2xl bg-[#1B2A3B] p-4 text-white">
                        <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                          {phase.section.phaseLabel || `Phase ${sIdx + 1}`}
                        </span>
                        <h4 className="mt-1 font-display text-base font-bold">
                          {phase.section.title}
                        </h4>
                        <PhasePlaylistTags sectionId={phase.section.id} className="mt-2" />
                      </div>
                      <div className="ml-3 border-l-2 border-indigo-400/70 pl-3 space-y-2.5">
                        {phase.section.topics
                          .filter((t) => showCompleted || t.status !== 'COMPLETED')
                          .map((topic, idx) => (
                            <GraphTopicNodeCard
                              key={topic.id}
                              topic={topic}
                              nodeTitle={topic.title}
                              estimatedMinutes={topic.estimatedMinutes}
                              labelPrefix={`${sIdx + 1}.${idx + 1}`}
                              selected={topic.id === companionTopic?.id}
                              onOpen={() => openInspector(topic)}
                              onToggleSubtopic={roadmap.isOwner ? onToggleSubtopic : undefined}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Floating Legend Pill (Bottom-Left) */}
          <div className="pointer-events-auto absolute bottom-3 left-3 z-20 hidden sm:flex items-center gap-3 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-slate-600 shadow-sm backdrop-blur-sm dark:border-slate-700/80 dark:bg-[#0F172A]/95 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Completed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              In Progress
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              On Hold
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" />
              Not Started
            </span>
          </div>

          {/* Floating Zoom Controls (Bottom-Right) */}
          <div className="pointer-events-auto absolute bottom-3 right-3 z-20 hidden md:flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-1.5 py-1 text-xs shadow-sm backdrop-blur-sm dark:border-slate-700/80 dark:bg-[#0F172A]/95">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.1).toFixed(2))))}
              aria-label="Zoom out roadmap"
              className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-11 text-center font-semibold text-navy-900 dark:text-slate-100">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              aria-label="Zoom in roadmap"
              className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(flowchartStyle === 'mindmap' ? 0.85 : 1)}
              aria-label="Reset zoom"
              title="Reset zoom"
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  if (document.fullscreenElement) {
                    await document.exitFullscreen();
                    setIsFullscreen(false);
                  } else if (scrollContainerRef.current?.requestFullscreen) {
                    await scrollContainerRef.current.requestFullscreen();
                    setIsFullscreen(true);
                  }
                } catch {
                  setIsFullscreen(false);
                }
              }}
              aria-label={isFullscreen ? 'Exit roadmap fullscreen' : 'Open roadmap fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Open full screen'}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. HORIZONTAL PHASE COLUMNS / TIMELINE VIEW */}
      {viewMode === 'timeline' && (
        <div className="flex gap-5 overflow-x-auto pb-4">
          {roadmap.sections.map((section, sIdx) => {
            const completed = section.topics.filter((t) => t.status === 'COMPLETED').length;
            const pct =
              section.topics.length === 0
                ? 0
                : Math.round((completed / section.topics.length) * 100);

            return (
              <div
                key={section.id}
                className="w-80 shrink-0 rounded-2xl border border-slate-200 bg-white shadow-soft flex flex-col dark:border-slate-800 dark:bg-[#0F172A]"
              >
                <div className="border-b border-slate-100 p-4 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      {section.phaseLabel || `Phase ${sIdx + 1}`}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {completed}/{section.topics.length}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-base font-bold text-navy-900 dark:text-white">
                    {section.title}
                  </h3>
                  <PhasePlaylistTags sectionId={section.id} className="mt-2" />
                  <Progress value={pct} className="mt-2.5 h-1.5" />
                </div>

                <div className="flex-1 space-y-2.5 bg-slate-50/60 p-3 dark:bg-[#0B111E]">
                  {section.topics.map((topic) => (
                    <div
                      key={topic.id}
                      onClick={() => openInspector(topic)}
                      className={cn(
                        'cursor-pointer rounded-xl border p-3 transition-all',
                        topicCardBorder(topic.status),
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <StatusIcon status={topic.status} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-navy-900">{topic.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <p className="text-[11px] text-slate-500">
                              {formatMinutes(topic.estimatedMinutes)} · {topic.subtopics?.length || 0}{' '}
                              subtopics
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. KANBAN BOARD VIEW */}
      {viewMode === 'kanban' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(
            [
              { status: 'NOT_STARTED', title: 'Not Started', dot: 'bg-slate-400' },
              { status: 'IN_PROGRESS', title: 'In Progress', dot: 'bg-blue-600' },
              { status: 'COMPLETED', title: 'Completed', dot: 'bg-emerald-600' },
              { status: 'ON_HOLD', title: 'On Hold', dot: 'bg-amber-500' },
            ] as Array<{ status: TopicStatus; title: string; dot: string }>
          ).map((col) => {
            const colTopics = allTopics.filter((t) => t.status === col.status);
            return (
              <div
                key={col.status}
                className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#0B111E]"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                    <h4 className="text-sm font-bold text-navy-900 dark:text-white">{col.title}</h4>
                  </div>
                  <Badge variant="slate">{colTopics.length}</Badge>
                </div>

                <div className="space-y-2.5">
                  {colTopics.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-white/70 p-4 text-center text-xs text-slate-400 dark:border-slate-700 dark:bg-[#0F172A]/70 dark:text-slate-500">
                      No topics
                    </p>
                  ) : (
                    colTopics.map((topic) => (
                      <div
                        key={topic.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-700/80 dark:bg-[#11192C]"
                      >
                        <button
                          type="button"
                          onClick={() => openInspector(topic)}
                          className="text-left font-semibold text-sm text-navy-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                        >
                          {topic.title}
                        </button>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {formatMinutes(topic.estimatedMinutes)} · {topic.priority}
                        </p>
                        {roadmap.isOwner && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {col.status !== 'IN_PROGRESS' && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => onStatusChange(topic.id, 'IN_PROGRESS')}
                              >
                                Start
                              </Button>
                            )}
                            {col.status !== 'COMPLETED' && (
                              <Button
                                variant="primary"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => onStatusChange(topic.id, 'COMPLETED')}
                              >
                                Complete
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. DETAILED LIST VIEW */}
      {viewMode === 'list' && (
        <div className="space-y-6">
          {roadmap.sections.map((section, idx) => (
            <Card key={section.id}>
              <CardHeader className="border-b border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                      {section.phaseLabel || `Section ${idx + 1}`}
                    </span>
                    <CardTitle className="mt-0.5 text-xl">{section.title}</CardTitle>
                    {section.description && (
                      <p className="mt-1 text-sm text-slate-500">{section.description}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <PhasePlaylistTags sectionId={section.id} />
                    <Badge variant="slate">
                      {section.topics.filter((t) => t.status === 'COMPLETED').length} /{' '}
                      {section.topics.length} completed
                    </Badge>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="divide-y divide-slate-100 p-0">
                {section.topics.map((topic) => {
                  const expanded = expandedListTopicId === topic.id;
                  return (
                    <div
                      key={topic.id}
                      className="p-5 transition hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <button
                          type="button"
                          onClick={() => setExpandedListTopicId(expanded ? null : topic.id)}
                          className="flex flex-1 items-start gap-3 text-left"
                        >
                          <StatusIcon status={topic.status} />
                          <div>
                            <h4 className="font-semibold text-navy-900">{topic.title}</h4>
                            {topic.description && (
                              <p className="mt-0.5 text-xs text-slate-500">{topic.description}</p>
                            )}
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span>
                                {formatMinutes(topic.actualMinutes)} /{' '}
                                {formatMinutes(topic.estimatedMinutes)}
                              </span>
                              <span>· {DIFFICULTY_LABELS[topic.difficulty]}</span>
                              <span>· Priority: {topic.priority}</span>
                            </div>
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button variant="ghost" size="sm" onClick={() => openInspector(topic)}>
                            Details
                          </Button>
                          {roadmap.isOwner && (
                            <Select
                              value={topic.status}
                              onChange={(e) =>
                                onStatusChange(topic.id, e.target.value as TopicStatus)
                              }
                              className="h-9 w-36 text-xs"
                              aria-label={`Status for ${topic.title}`}
                            >
                              <option value="NOT_STARTED">Not Started</option>
                              <option value="IN_PROGRESS">In Progress</option>
                              <option value="COMPLETED">Completed</option>
                              <option value="ON_HOLD">On Hold</option>
                            </Select>
                          )}
                        </div>
                      </div>

                      {expanded && (
                        <div className="mt-4 ml-8 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-[#11192C]">
                          {topic.subtopics?.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                                Subtopics
                              </p>
                              {topic.subtopics.map((st) => (
                                <label
                                  key={st.id}
                                  className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"
                                >
                                  <input
                                    type="checkbox"
                                    checked={st.completed}
                                    disabled={!roadmap.isOwner}
                                    onChange={() => onToggleSubtopic(topic, st.id)}
                                  />
                                  <span
                                    className={st.completed ? 'line-through text-slate-400' : ''}
                                  >
                                    {st.title}
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
          </div>
        </div>

        {isDockOpen && (
          <div
            className={cn(
              'min-w-0 lg:sticky lg:top-20',
              dockWide ? 'lg:col-span-6' : 'lg:col-span-5',
            )}
          >
            <div className="flex h-[78vh] min-h-[500px] max-h-[840px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft dark:border-slate-800 dark:bg-[#0F172A]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-[#0B1120]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (!viewedAttachment && attachmentsList.length > 0) {
                        setViewedAttachment(attachmentsList[0]);
                      } else if (!viewedAttachment) {
                        setAttachmentsOpen(true);
                        return;
                      }
                      setDockTab('attachment');
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                      dockTab === 'attachment'
                        ? 'bg-white text-blue-700 shadow-2xs dark:bg-slate-800 dark:text-blue-300'
                        : 'text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                    )}
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>Attachment</span>
                    {attachmentCount > 0 && (
                      <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] leading-none text-white">
                        {attachmentCount}
                      </span>
                    )}
                  </button>

                  {renderYoutubePlayer && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDockTab('playlist')}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                          dockTab === 'playlist'
                            ? 'bg-white text-red-600 shadow-2xs dark:bg-slate-800 dark:text-red-400'
                            : 'text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                        )}
                      >
                        <ListVideo className="h-3.5 w-3.5" />
                        <span>Playlist</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDockTab('ai')}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                          dockTab === 'ai'
                            ? 'bg-white text-violet-700 shadow-2xs dark:bg-slate-800 dark:text-violet-300'
                            : 'text-slate-600 hover:text-navy-900 dark:text-slate-400 dark:hover:text-white',
                        )}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Zuno AI</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDockWide((prev) => !prev)}
                    title={dockWide ? 'Use compact split' : 'Widen study dock'}
                    className="hidden lg:inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {dockWide ? '55/45' : '50/50'}
                  </button>
                  <button
                    type="button"
                    aria-label="Close study dock"
                    onClick={() => {
                      setViewedAttachment(null);
                      setDockTab(null);
                    }}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden">
                <div className={cn('h-full', dockTab === 'attachment' ? 'block' : 'hidden')}>
                  {viewedAttachment ? (
                    <RoadmapAttachmentViewerPanel
                      embedded
                      attachment={viewedAttachment}
                      attachments={attachmentsList}
                      getDownloadUrl={getAttachmentDownloadUrl}
                      onSelect={setViewedAttachment}
                      onClose={() => {
                        setViewedAttachment(null);
                        setDockTab(null);
                      }}
                      onOpenYouTube={(url, title) => {
                        onMainModeChange?.('youtube');
                        onOpenYouTube?.(url, title);
                      }}
                    />
                  ) : null}
                </div>
                <div
                  ref={setPlaylistSlotEl}
                  className={cn('h-full flex flex-col', dockTab === 'playlist' ? 'flex' : 'hidden')}
                />
                <div
                  ref={setAiSlotEl}
                  className={cn('h-full flex flex-col', dockTab === 'ai' ? 'flex' : 'hidden')}
                />
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* TOPIC NODE INSPECTOR DIALOG */}
      <Dialog
        open={Boolean(inspectedTopic)}
        onClose={() => setInspectedTopicId(null)}
        title={inspectedTopic?.title || 'Topic Details'}
        description={
          inspectedTopic
            ? `${DIFFICULTY_LABELS[inspectedTopic.difficulty]} · Priority ${inspectedTopic.priority} · Est. ${formatMinutes(inspectedTopic.estimatedMinutes)}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {inspectedTopic && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 dark:bg-[#11192C]">
              <Badge variant={statusBadgeVariant(inspectedTopic.status)}>
                {STATUS_LABELS[inspectedTopic.status]}
              </Badge>
              {roadmap.isOwner && (
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={inspectedTopic.status}
                    onChange={(e) =>
                      onStatusChange(inspectedTopic.id, e.target.value as TopicStatus)
                    }
                    className="h-8 w-36 text-xs"
                  >
                    <option value="NOT_STARTED">Not Started</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="ON_HOLD">On Hold</option>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onStudyTopic(inspectedTopic.id)}
                  >
                    <Play className="h-3.5 w-3.5 text-blue-600" />
                    Study
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onQuizTopic(inspectedTopic.id)}
                  >
                    <BookOpen className="h-3.5 w-3.5 text-violet-600" />
                    Quiz Me
                  </Button>
                </div>
              )}
            </div>

            {inspectedTopic.description && (
              <p className="text-sm text-slate-700 leading-relaxed">{inspectedTopic.description}</p>
            )}

            {inspectedTopic.learningObjectives?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Learning Objectives
                </p>
                <ul className="mt-2 list-disc pl-5 space-y-1 text-sm text-slate-700">
                  {inspectedTopic.learningObjectives.map((obj, idx) => (
                    <li key={idx}>{obj}</li>
                  ))}
                </ul>
              </div>
            )}

            {inspectedTopic.subtopics?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Subtopics Checklist
                </p>
                <div className="mt-2 space-y-2">
                  {inspectedTopic.subtopics.map((st) => (
                    <label
                      key={st.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60"
                    >
                      <input
                        type="checkbox"
                        checked={st.completed}
                        disabled={!roadmap.isOwner}
                        onChange={() => onToggleSubtopic(inspectedTopic, st.id)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <span className={st.completed ? 'line-through text-slate-400' : ''}>
                        {st.title}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {roadmap.isOwner && (
              <div>
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Personal Notes
                  </p>
                  {!editingNotes && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotesDraft(inspectedTopic.notes || '');
                        setEditingNotes(true);
                      }}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Edit notes
                    </button>
                  )}
                </div>
                {editingNotes ? (
                  <div className="mt-2 space-y-2">
                    <Textarea
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      placeholder="Write study notes, takeaways, or formulas..."
                    />
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditingNotes(false)}>
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={savingNotes}
                        onClick={() => {
                          onSaveNotes(inspectedTopic.id, notesDraft);
                          setEditingNotes(false);
                        }}
                      >
                        Save Notes
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-[#11192C] dark:text-slate-300">
                    {inspectedTopic.notes || 'No personal notes yet.'}
                  </p>
                )}
              </div>
            )}

            {inspectedTopic.resources?.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Resources
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {inspectedTopic.resources.map((res) => {
                    const safeUrl = getSafeUrl(res.url, true);
                    return (
                      <div
                        key={res.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#11192C]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-navy-900">{res.title}</p>
                          <span className="text-slate-500">
                            {RESOURCE_TYPE_LABELS[res.type] || res.type}
                          </span>
                        </div>
                        {safeUrl &&
                          (onOpenYouTube && parseYouTubeUrl(safeUrl) ? (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenYouTube(safeUrl, res.title);
                                setInspectedTopicId(null);
                              }}
                              title={`Play in built-in YouTube player: ${safeUrl}`}
                              className="ml-2 inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-600 transition hover:bg-red-100 dark:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/25"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              Play
                            </button>
                          ) : (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ml-2 text-blue-600 hover:text-blue-700"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>

      <RoadmapAttachmentsModal
        open={attachmentsOpen}
        onClose={() => setAttachmentsOpen(false)}
        roadmapId={roadmap.id}
        roadmapTitle={roadmap.title}
        isOwner={roadmap.isOwner}
        initialAttachments={attachmentsList}
        onCountChange={setAttachmentCount}
        onAttachmentsChange={handleAttachmentsChange}
        onOpenFile={handleOpenAttachmentFile}
      />
    </div>
    </PhasePlaylistsContext.Provider>
    </OpenYouTubeContext.Provider>
  );
}
