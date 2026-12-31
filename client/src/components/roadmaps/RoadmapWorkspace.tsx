import type { RoadmapAttachmentItem } from '@roadcode/shared';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock3,
  Columns2,
  FileSpreadsheet,
  GitFork,
  List,
  ListVideo,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Play,
  Rows2,
  Search,
  Sparkles,
  Youtube,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { cn, formatMinutes, getSafeUrl } from '../../lib/utils';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import { Badge } from '../ui/badge';
import { Button, buttonVariants } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Progress } from '../ui/progress';
import { RoadmapAttachmentsModal } from './RoadmapAttachmentsModal';
import { RoadmapAttachmentViewerPanel } from './RoadmapAttachmentViewerPanel';
import { YouTubeLearningSection, type YouTubeExternalSelection } from './YouTubeLearningSection';
import { WorkspaceGraph } from './visualizer/WorkspaceGraph';
import { WorkspaceStatus, topicStateLabel } from './visualizer/WorkspaceStatus';
import { WorkspaceTopicPanel, type WorkspaceTopicActions } from './visualizer/WorkspaceTopicPanel';
import { getWorkspaceTopics } from './visualizer/workspaceTopics';

type WorkspaceView = 'graph' | 'timeline' | 'study' | 'classic';
type Panel = 'topic' | 'youtube' | 'attachment';
type StudyTab = 'playlist' | 'docs' | 'ai';
type StudyLayout = 'split' | 'stacked';

const STUDY_PREFS_KEY = 'roadcode_study_studio_prefs_v1';
const DEFAULT_STUDY_LEFT_PCT = 68;
const MIN_STUDY_LEFT_PCT = 48;
const MAX_STUDY_LEFT_PCT = 80;
const desktopQuery = '(min-width: 1024px)';
const borders = 'border-[var(--rc-border)]';
const surface = 'bg-[var(--rc-surface)]';

interface StudyStudioPrefs {
  layout: StudyLayout;
  leftPct: number;
}

function clampStudyLeftPct(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_STUDY_LEFT_PCT;
  return Math.min(MAX_STUDY_LEFT_PCT, Math.max(MIN_STUDY_LEFT_PCT, Number(value.toFixed(1))));
}

function readStudyStudioPrefs(): StudyStudioPrefs {
  try {
    const raw = window.localStorage.getItem(STUDY_PREFS_KEY);
    if (!raw) return { layout: 'split', leftPct: DEFAULT_STUDY_LEFT_PCT };
    const parsed = JSON.parse(raw) as { layout?: unknown; leftPct?: unknown };
    return {
      layout: parsed.layout === 'stacked' ? 'stacked' : 'split',
      leftPct: clampStudyLeftPct(typeof parsed.leftPct === 'number' ? parsed.leftPct : DEFAULT_STUDY_LEFT_PCT),
    };
  } catch {
    return { layout: 'split', leftPct: DEFAULT_STUDY_LEFT_PCT };
  }
}

function writeStudyStudioPrefs(prefs: StudyStudioPrefs) {
  try {
    window.localStorage.setItem(STUDY_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

const STUDY_TABS: Array<{ id: StudyTab; label: string }> = [
  { id: 'playlist', label: 'Playlist' },
  { id: 'docs', label: 'Docs' },
  { id: 'ai', label: 'Zuno AI' },
];

function subscribeToDesktop(callback: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function navigateTopicButtons(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
    return;
  const buttons = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      '[data-topic-nav], [data-workspace-node]',
    ),
  ].filter((button) => !button.closest('[hidden]'));
  const index = buttons.indexOf(event.target as HTMLButtonElement);
  if (index === -1) return;
  event.preventDefault();
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : Math.max(
            0,
            Math.min(
              buttons.length - 1,
              index + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1),
            ),
          );
  buttons[next]?.focus();
}

export function RoadmapWorkspace({
  roadmap,
  title,
  cloned,
  actions,
  menu,
  notice,
  emptyState,
  classic,
}: {
  roadmap: RoadmapFull;
  title: string;
  cloned: boolean;
  actions: WorkspaceTopicActions;
  menu: ReactNode;
  notice?: ReactNode;
  emptyState: ReactNode;
  classic: ReactNode;
}) {
  const desktop = useSyncExternalStore(
    subscribeToDesktop,
    () => window.matchMedia(desktopQuery).matches,
    () => false,
  );
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStudyMode = searchParams.get('mode') === 'study';
  const [view, setView] = useState<WorkspaceView>(() => (initialStudyMode ? 'study' : 'graph'));
  const [selectedId, setSelectedId] = useState<string>();
  const [reveal, setReveal] = useState<{ topicId?: string; phaseId?: string } | null>(null);
  const [query, setQuery] = useState('');
  const [phaseOverrides, setPhaseOverrides] = useState<Record<string, boolean>>({});
  const [expandedId, setExpandedId] = useState<string>();
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [resourcesOpen, setResourcesOpen] = useState(true);
  const [mobileResourcesOpen, setMobileResourcesOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>('topic');
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [attachmentList, setAttachmentList] = useState(roadmap.attachments ?? []);
  const [attachment, setAttachment] = useState<RoadmapAttachmentItem | undefined>(
    () => roadmap.attachments?.[0],
  );
  const [externalVideo, setExternalVideo] = useState<YouTubeExternalSelection | null>(null);
  const [studyPrefs] = useState<StudyStudioPrefs>(() => readStudyStudioPrefs());
  const [studyTab, setStudyTab] = useState<StudyTab>('playlist');
  const [studyLayout, setStudyLayout] = useState<StudyLayout>(studyPrefs.layout);
  const [studyLeftPct, setStudyLeftPct] = useState<number>(studyPrefs.leftPct);
  const [focusMode, setFocusMode] = useState(false);
  const [docsMaximized, setDocsMaximized] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(false);
  const [isStudyResizing, setIsStudyResizing] = useState(false);
  const [studyPlaylistSlot, setStudyPlaylistSlot] = useState<HTMLDivElement | null>(null);
  const [studyAiSlot, setStudyAiSlot] = useState<HTMLDivElement | null>(null);
  const studySplitRef = useRef<HTMLDivElement>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => resizeCleanupRef.current?.(), []);
  const companionRef = useRef<HTMLElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const outlineRef = useRef<HTMLElement>(null);
  const model = useMemo(() => getWorkspaceTopics(roadmap.sections), [roadmap.sections]);
  const firstTopicId = model.byId.keys().next().value;
  const active =
    model.byId.get(selectedId ?? '') ??
    model.byId.get(model.currentId ?? '') ??
    model.byId.get(firstTopicId ?? '');
  const activeSection = roadmap.sections.find((section) => section.id === active?.sectionId);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleSections = useMemo(
    () =>
      !normalizedQuery
        ? roadmap.sections
        : roadmap.sections.flatMap((section) => {
            if (
              section.title.toLowerCase().includes(normalizedQuery) ||
              section.phaseLabel?.toLowerCase().includes(normalizedQuery)
            )
              return [section];
            const topics = section.topics.filter((topic) =>
              topic.title.toLowerCase().includes(normalizedQuery),
            );
            return topics.length ? [{ ...section, topics }] : [];
          }),
    [roadmap.sections, normalizedQuery],
  );
  const youtubeTopics = useMemo(
    () =>
      Array.from(model.byId.values(), ({ id, title: topicTitle }) => ({ id, title: topicTitle })),
    [model.byId],
  );
  const youtubeTopicTitles = useMemo(
    () => youtubeTopics.map((topic) => topic.title),
    [youtubeTopics],
  );
  const youtubeResources = useMemo(() => {
    const links = [
      ...(roadmap.resources ?? []),
      ...Array.from(model.byId.values()).flatMap((topic) => topic.resources ?? []),
    ];
    for (const node of roadmap.graphData?.nodes ?? []) {
      const safeUrl = getSafeUrl(node.url, false);
      if (!safeUrl) continue;
      links.push({
        id: `node:${node.id}`,
        title: node.title,
        url: safeUrl,
        description: node.description ?? '',
        type: 'OTHER',
        verified: false,
      });
    }
    return links;
  }, [model.byId, roadmap.graphData?.nodes, roadmap.resources]);
  const activeStudyAttachment =
    attachment && attachmentList.some((item) => item.id === attachment.id)
      ? attachment
      : attachmentList[0];

  useEffect(() => {
    if (searchParams.get('mode') === 'study') {
      setView('study');
      setFocusMode(false);
      window.dispatchEvent(
        new CustomEvent('roadcode:sidebar-collapsed', { detail: { collapsed: true } }),
      );
    }
  }, [searchParams]);

  useEffect(() => {
    writeStudyStudioPrefs({ layout: studyLayout, leftPct: studyLeftPct });
  }, [studyLayout, studyLeftPct]);

  useEffect(() => {
    if (!docsMaximized) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setDocsMaximized(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [docsMaximized]);

  const handleStudyResizeStart = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const container = studySplitRef.current;
    if (!container) return;
    resizeCleanupRef.current?.();
    setIsStudyResizing(true);

    const onMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setStudyLeftPct(clampStudyLeftPct(pct));
    };

    const onUp = () => {
      setIsStudyResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
      resizeCleanupRef.current = null;
    };

    resizeCleanupRef.current = onUp;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
  }, []);

  const handleStudyResizeKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setStudyLeftPct((prev) => clampStudyLeftPct(prev - 3));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setStudyLeftPct((prev) => clampStudyLeftPct(prev + 3));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setStudyLeftPct(MIN_STUDY_LEFT_PCT);
    } else if (event.key === 'End') {
      event.preventDefault();
      setStudyLeftPct(MAX_STUDY_LEFT_PCT);
    }
  }, []);

  const handleQuickAskAi = useCallback(() => {
    setFocusMode(false);
    setStudyTab('ai');
    if (!desktop) {
      requestAnimationFrame(() =>
        companionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }),
      );
    }
  }, [desktop]);

  const handleStudyTabKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = STUDY_TABS.findIndex((t) => t.id === studyTab);
    const nextIdx =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? STUDY_TABS.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + STUDY_TABS.length) %
            STUDY_TABS.length;
    const nextTab = STUDY_TABS[nextIdx];
    setStudyTab(nextTab.id);
    document.getElementById(`study-tab-${nextTab.id}`)?.focus();
  }, [studyTab]);

  const isSplitDesktop = desktop && studyLayout === 'split';
  const showCompanion = !focusMode;
  const effectiveLeftPct = dockExpanded ? 50 : studyLeftPct;

  const openPanel = useCallback(
    (next: Panel) => {
      setPanel(next);
      if (desktop) setResourcesOpen(true);
      else setMobileResourcesOpen(true);
    },
    [desktop],
  );

  const selectTopic = useCallback(
    (id: string) => {
      setSelectedId(id);
      openPanel('topic');
    },
    [openPanel],
  );

  const jumpToTopic = (id: string) => {
    if (view === 'classic') setView('graph');
    setQuery('');
    setExpandedId(id);
    setReveal({ topicId: id });
    selectTopic(id);
    requestAnimationFrame(() => {
      const topic = [
        ...(timelineRef.current?.querySelectorAll<HTMLElement>('[data-topic-nav]') ?? []),
      ].find((node) => node.dataset.topicNav === id);
      if (timelineRef.current && desktop && topic) {
        const viewport = timelineRef.current;
        viewport.scrollTop +=
          topic.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 12;
      } else {
        topic?.scrollIntoView?.({ block: 'center' });
      }
    });
  };

  const syncModeParam = useCallback(
    (next: WorkspaceView) => {
      const nextParams = new URLSearchParams(searchParams);
      if (next === 'study') {
        nextParams.set('mode', 'study');
      } else {
        nextParams.delete('mode');
      }
      if (nextParams.toString() !== searchParams.toString()) {
        setSearchParams(nextParams, { replace: true });
      }
    },
    [searchParams, setSearchParams],
  );

  const openStudyStudio = useCallback(() => {
    const nextTopic = model.currentId ?? active?.id;
    if (nextTopic) setSelectedId(nextTopic);
    if (!attachment && attachmentList.length > 0) {
      setAttachment(attachmentList[0]);
    }
    setFocusMode(false);
    setView('study');
    const wasStudyParam = searchParams.get('mode') === 'study';
    syncModeParam('study');
    if (wasStudyParam) {
      window.dispatchEvent(
        new CustomEvent('roadcode:sidebar-collapsed', { detail: { collapsed: true } }),
      );
    }
  }, [active?.id, attachment, attachmentList, model.currentId, searchParams, syncModeParam]);

  const changeView = (next: WorkspaceView) => {
    setView(next);
    syncModeParam(next);
    if (next === 'graph' && active) setReveal({ topicId: active.id });
    if (next === 'timeline' && active) setExpandedId(active.id);
    if (next === 'study') {
      if (!attachment && attachmentList.length > 0) setAttachment(attachmentList[0]);
      setFocusMode(false);
      setDocsMaximized(false);
    }
  };

  const getDownloadUrl = useCallback(
    (file: RoadmapAttachmentItem, inline?: boolean) => {
      if (file.fileUrl && getSafeUrl(file.fileUrl)) return file.fileUrl;
      const prefix = roadmap.isOwner || user ? '/api/v1/roadmaps' : '/api/v1/roadmaps/public';
      return `${prefix}/${roadmap.id}/attachments/${file.id}/download${inline ? '?inline=1' : ''}`;
    },
    [roadmap.id, roadmap.isOwner, user],
  );
  const onOpenVideo = (url: string, videoTitle?: string) => {
    setExternalVideo({ url, title: videoTitle, nonce: Date.now() });
    if (view !== 'study') {
      openPanel('youtube');
    }
  };

  const panelTitle =
    panel === 'youtube'
      ? 'Roadmap videos'
      : panel === 'attachment'
        ? 'Attachment preview'
        : (active?.title ?? 'Topic resources');
  const resources =
    panel === 'youtube' ? (
      <YouTubeLearningSection
        compact
        inResourcePanel
        showVideoTools
        roadmapId={roadmap.id}
        roadmapTitle={roadmap.title}
        isOwner={roadmap.isOwner}
        topics={youtubeTopics}
        resources={youtubeResources}
        externalSelection={externalVideo}
      />
    ) : panel === 'attachment' && attachment ? (
      <RoadmapAttachmentViewerPanel
        attachment={attachment}
        attachments={attachmentList}
        getDownloadUrl={getDownloadUrl}
        onSelect={setAttachment}
        onClose={() => setPanel('topic')}
        onOpenYouTube={onOpenVideo}
        embedded
      />
    ) : active && activeSection ? (
      <WorkspaceTopicPanel
        key={active.id}
        roadmap={roadmap}
        topic={active}
        section={activeSection}
        prerequisites={model.blocked.get(active.id)}
        actions={{
          ...actions,
          onStatusChange: (id, status) => {
            setSelectedId(id);
            actions.onStatusChange(id, status);
          },
        }}
      />
    ) : (
      <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-[var(--rc-text-secondary)]">
        <BookOpen size={22} aria-hidden="true" />
        Select a topic to see its study materials.
      </div>
    );

  const search = (id: string) => (
    <div className="relative min-w-0 flex-1">
      <Search
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-3.5 text-[var(--rc-text-secondary)]"
      />
      <Input
        id={id}
        aria-label="Search phases and topics"
        type="search"
        placeholder="Find a topic…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setQuery('');
          if (event.key === 'Enter' && normalizedQuery) {
            const first = visibleSections.find((section) => section.topics.length)?.topics[0];
            if (first) jumpToTopic(first.id);
          }
          if (event.key === 'ArrowDown') {
            const first = (
              desktop ? outlineRef.current : timelineRef.current
            )?.querySelector<HTMLElement>('[data-topic-nav]');
            if (first) {
              event.preventDefault();
              first.focus();
            }
          }
        }}
        className="h-11 pl-9 text-sm"
      />
    </div>
  );

  return (
    <div
      className={cn(
        'min-w-0 text-[var(--rc-text)]',
        view === 'study'
          ? 'flex flex-col lg:h-[calc(100dvh-4rem)] lg:overflow-hidden'
          : view !== 'classic' && 'lg:flex lg:h-[max(42rem,calc(100dvh-4rem))] lg:flex-col',
      )}
    >
      {view === 'study' ? (
        <header
          className={cn(
            'sticky top-16 z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 sm:px-4 lg:static lg:flex-nowrap',
            surface,
            borders,
          )}
        >
          {/* Left: back + compact title + progress */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Link
              to={roadmap.isOwner ? '/roadmaps' : '/explore'}
              aria-label={roadmap.isOwner ? 'Back to My Roadmaps' : 'Back to Explore'}
              className={cn(
                buttonVariants({ variant: 'outline', size: 'icon' }),
                'size-8 shrink-0',
              )}
            >
              <ArrowLeft size={15} />
            </Link>
            <div className="flex min-w-0 flex-col">
              <div className="flex min-w-0 items-center gap-2">
                <h1
                  title={roadmap.description || title}
                  className="truncate font-display text-sm font-bold leading-tight text-[var(--rc-text)] sm:text-[15px]"
                >
                  {title}
                </h1>
                {cloned && <Badge variant="slate" className="hidden shrink-0 sm:inline-flex">Cloned</Badge>}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--rc-text-secondary)]">
                <Progress
                  value={roadmap.progress.percentage}
                  label="Roadmap completion"
                  className="h-1 w-10 sm:w-14"
                />
                <span className="font-semibold tabular-nums text-[var(--rc-text)]">
                  {roadmap.progress.percentage}%
                </span>
                <span className="tabular-nums">
                  {roadmap.progress.completedTopics}/{roadmap.progress.totalTopics}
                </span>
                <span
                  className="hidden items-center gap-1 whitespace-nowrap md:inline-flex"
                  title={`Estimated time: ${formatMinutes(roadmap.progress.totalEstimatedMinutes)}`}
                >
                  <Clock3 size={12} aria-hidden="true" />
                  {formatMinutes(roadmap.progress.totalActualMinutes)}
                </span>
              </div>
            </div>
          </div>

          {/* Right: navigation + layout selector + Focus + menu */}
          <div className="flex shrink-0 items-center gap-1.5">
            {desktop && (
              <div
                role="group"
                aria-label="Roadmap view"
                className="flex items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={false}
                  onClick={() => changeView('graph')}
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--rc-text-secondary)] transition-colors hover:text-[var(--rc-text)]"
                >
                  <GitFork size={13} aria-hidden="true" />
                  <span>Flow Graph</span>
                </button>
                <button
                  type="button"
                  aria-pressed={false}
                  onClick={() => changeView('timeline')}
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--rc-text-secondary)] transition-colors hover:text-[var(--rc-text)]"
                >
                  <List size={13} aria-hidden="true" />
                  <span>Timeline</span>
                </button>
                <button
                  type="button"
                  aria-pressed={true}
                  onClick={() => changeView('study')}
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--rc-surface)] px-2 text-xs font-semibold text-[var(--rc-text)] shadow-sm ring-1 ring-[var(--rc-border)]"
                >
                  <Youtube size={13} aria-hidden="true" />
                  <span>Study Studio</span>
                </button>
              </div>
            )}

            {!desktop && (
              <div
                role="group"
                aria-label="Roadmap view"
                className="flex items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => changeView('timeline')}
                  aria-label="Timeline view"
                  title="Timeline"
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]"
                >
                  <List size={13} aria-hidden="true" />
                  <span className="hidden sm:inline">Timeline</span>
                </button>
                <button
                  type="button"
                  aria-pressed={true}
                  aria-label="Study Studio view"
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--rc-surface)] px-2 text-[11px] font-semibold text-[var(--rc-text)] shadow-sm"
                >
                  <Youtube size={13} aria-hidden="true" />
                  <span className="hidden sm:inline">Studio</span>
                </button>
              </div>
            )}

            {desktop && (
              <div
                role="group"
                aria-label="Study Studio layout"
                className="flex items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={!focusMode && studyLayout === 'split'}
                  onClick={() => {
                    setFocusMode(false);
                    setStudyLayout('split');
                  }}
                  title="Split layout: video beside companion dock"
                  className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors',
                    !focusMode && studyLayout === 'split'
                      ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                      : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                  )}
                >
                  <Columns2 size={13} aria-hidden="true" />
                  <span>Split</span>
                </button>
                <button
                  type="button"
                  aria-pressed={!focusMode && studyLayout === 'stacked'}
                  onClick={() => {
                    setFocusMode(false);
                    setStudyLayout('stacked');
                  }}
                  title="Stacked layout: video above side-by-side panels"
                  className={cn(
                    'inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors',
                    !focusMode && studyLayout === 'stacked'
                      ? 'bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                      : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]',
                  )}
                >
                  <Rows2 size={13} aria-hidden="true" />
                  <span>Stacked</span>
                </button>
              </div>
            )}

            <button
              type="button"
              aria-pressed={focusMode}
              onClick={() => setFocusMode((prev) => !prev)}
              title={focusMode ? 'Exit Focus mode' : 'Focus mode: maximize video'}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                focusMode
                  ? 'border-[var(--rc-button)] bg-[var(--rc-button)] text-[var(--rc-button-text)]'
                  : 'border-[var(--rc-border)] bg-[var(--rc-surface)] text-[var(--rc-text)] hover:bg-[var(--rc-wash)]',
              )}
            >
              {focusMode ? (
                <>
                  <Minimize2 size={13} aria-hidden="true" />
                  <span className="hidden sm:inline">Exit Focus</span>
                </>
              ) : (
                <>
                  <Maximize2 size={13} aria-hidden="true" />
                  <span className="hidden sm:inline">Focus</span>
                </>
              )}
            </button>

            <div className="[&_button.size-11]:size-8">{menu}</div>
          </div>
        </header>
      ) : (
        <header
          className={cn(
            'sticky top-16 z-20 shrink-0 border-b px-3 py-2.5 shadow-sm sm:px-5',
            surface,
            borders,
          )}
        >
          <div className="flex items-center justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Link
                to={roadmap.isOwner ? '/roadmaps' : '/explore'}
                aria-label={roadmap.isOwner ? 'Back to My Roadmaps' : 'Back to Explore'}
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'icon' }),
                  'size-11 shrink-0',
                )}
              >
                <ArrowLeft size={17} />
              </Link>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--rc-text-secondary)]">
                  <span className="break-words [overflow-wrap:anywhere]">{roadmap.category}</span>
                  {cloned && <Badge variant="slate">Cloned</Badge>}
                </div>
                <h1
                  title={roadmap.description || undefined}
                  className="break-words font-display text-lg font-extrabold leading-snug [overflow-wrap:anywhere] sm:text-xl"
                >
                  {title}
                </h1>
              </div>
            </div>
            {menu}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--rc-text-secondary)]">
              <div className="flex items-center gap-1.5">
                <Progress
                  value={roadmap.progress.percentage}
                  label="Roadmap completion"
                  className="h-1.5 w-12 sm:w-16"
                />
                <span className="font-bold tabular-nums text-[var(--rc-text)]">
                  {roadmap.progress.percentage}%
                </span>
                <span className="tabular-nums">
                  · {roadmap.progress.completedTopics}/{roadmap.progress.totalTopics} topics
                </span>
              </div>
              <span
                className="inline-flex items-center gap-1 whitespace-nowrap"
                title={`Estimated time: ${formatMinutes(roadmap.progress.totalEstimatedMinutes)}`}
              >
                <Clock3 size={14} aria-hidden="true" />{' '}
                {formatMinutes(roadmap.progress.totalActualMinutes)} studied
              </span>
            </div>

            <div className="flex max-w-full flex-wrap items-center gap-1.5">
              {desktop && (
                <div
                  role="group"
                  aria-label="Roadmap view"
                  className="flex flex-wrap items-center rounded-lg bg-[var(--rc-bg-secondary)] p-0.5"
                >
                  <Button
                    size="sm"
                    variant={view === 'graph' ? 'outline' : 'ghost'}
                    aria-pressed={view === 'graph'}
                    onClick={() => changeView('graph')}
                  >
                    <GitFork size={14} /> Flow Graph
                  </Button>
                  <Button
                    size="sm"
                    variant={view === 'timeline' ? 'outline' : 'ghost'}
                    aria-pressed={view === 'timeline'}
                    onClick={() => changeView('timeline')}
                  >
                    <List size={15} /> Timeline
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-pressed={false}
                    onClick={() => changeView('study')}
                  >
                    <Youtube size={15} /> Study Studio
                  </Button>
                </div>
              )}
              <Button
                variant="primary"
                className="h-11 px-3 text-xs"
                aria-pressed={false}
                onClick={openStudyStudio}
              >
                <Play size={14} aria-hidden="true" />{' '}
                {model.currentId ? 'Resume Learning' : 'Review Roadmap'}
              </Button>
            </div>
          </div>
        </header>
      )}

      {notice && <div className="shrink-0 px-3 pt-2 sm:px-4">{notice}</div>}

      {view !== 'study' && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-1.5 sm:px-5">
          <Button
            size="sm"
            variant="ghost"
            className="h-11 lg:h-8"
            aria-pressed={false}
            onClick={openStudyStudio}
          >
            <Youtube size={16} /> Videos
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-11 lg:h-8"
            onClick={() => {
              if (view === 'classic') setView('graph');
              setAttachmentsOpen(true);
            }}
          >
            <Paperclip size={15} /> Attachments
            {attachmentList.length ? ` (${attachmentList.length})` : ''}
          </Button>
          <Button
            size="sm"
            variant={view === 'classic' ? 'secondary' : 'ghost'}
            className="h-11 lg:h-8"
            aria-pressed={view === 'classic'}
            onClick={() => changeView(view === 'classic' ? 'graph' : 'classic')}
          >
            {view === 'classic' ? 'Learning workspace' : 'More graph layouts'}
          </Button>
        </div>
      )}

      {view === 'classic' ? (
        <div className="min-w-0 p-3 sm:p-5">{classic}</div>
      ) : view === 'study' ? (
        <div
          aria-label="Study Studio"
          ref={studySplitRef}
          className={cn(
            'flex min-w-0 flex-1 flex-col bg-[var(--rc-bg)]',
            isSplitDesktop ? 'lg:min-h-0 lg:flex-row lg:overflow-hidden' : 'lg:min-h-0 lg:overflow-y-auto',
          )}
        >
          {/* Video workspace (68% default in Split, 100% in Focus or Stacked) */}
          <section
            aria-label="YouTube video workspace"
            style={
              isSplitDesktop && showCompanion
                ? { width: `${effectiveLeftPct}%` }
                : { width: '100%' }
            }
            className={cn(
              'min-w-0 shrink-0 p-2.5 sm:p-3 lg:px-4 lg:py-2.5',
              isSplitDesktop && 'lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain',
              focusMode && 'lg:flex-1 lg:overflow-y-auto',
              isStudyResizing && 'pointer-events-none select-none',
            )}
          >
            <YouTubeLearningSection
              compact
              studyStudio
              showVideoTools
              autoSelectFirstSaved
              playerMaxWidthCss={
                desktop
                  ? focusMode
                    ? 'calc((100dvh - 16.5rem) * 16 / 9)'
                    : studyLayout === 'stacked'
                      ? 'calc((100dvh - 21rem) * 16 / 9)'
                      : 'calc((100dvh - 19.25rem) * 16 / 9)'
                  : undefined
              }
              onQuickAskAi={handleQuickAskAi}
              roadmapId={roadmap.id}
              roadmapTitle={roadmap.title}
              isOwner={roadmap.isOwner}
              trackStudyTime={true}
              enableAiChat={Boolean(user)}
              initialTopicId={active?.id}
              topicTitles={youtubeTopicTitles}
              topics={youtubeTopics}
              resources={youtubeResources}
              externalSelection={externalVideo}
              playlistContainer={studyPlaylistSlot}
              aiContainer={studyAiSlot}
            />
          </section>

          {/* Draggable vertical divider (Desktop Split mode only) */}
          {isSplitDesktop && showCompanion && !dockExpanded && (
            <div
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label="Resize video and companion panel"
              aria-valuemin={MIN_STUDY_LEFT_PCT}
              aria-valuemax={MAX_STUDY_LEFT_PCT}
              aria-valuenow={Math.round(studyLeftPct)}
              title="Drag or use arrow keys to resize (double-click to reset)"
              onPointerDown={handleStudyResizeStart}
              onKeyDown={handleStudyResizeKeyDown}
              onDoubleClick={() => setStudyLeftPct(DEFAULT_STUDY_LEFT_PCT)}
              className="group flex w-1.5 shrink-0 cursor-col-resize items-center justify-center border-x border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] transition-colors hover:bg-[var(--rc-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]"
            >
              <span className="h-10 w-0.5 rounded-full bg-[var(--rc-placeholder)] opacity-60 transition-opacity group-hover:opacity-100" />
            </div>
          )}

          {/* Docs maximized backdrop */}
          {docsMaximized && (
            <div
              className="fixed inset-0 z-40 bg-[var(--rc-overlay)]"
              aria-hidden="true"
              onClick={() => setDocsMaximized(false)}
            />
          )}

          {/* Companion dock (Tabbed in Split/Mobile/Tablet; 3-column side by side in Stacked) */}
          <aside
            ref={companionRef}
            aria-label="Study companion panel"
            hidden={!showCompanion}
            className={cn(
              'min-w-0 bg-[var(--rc-surface)]',
              !showCompanion
                ? 'hidden'
                : studyLayout === 'stacked' && desktop
                  ? 'border-t border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-3 sm:p-4'
                  : 'flex flex-1 flex-col border-t border-[var(--rc-border)] lg:min-h-0 lg:border-t-0',
              isStudyResizing && 'pointer-events-none select-none',
            )}
          >
            {/* Tab bar (Split mode + tablet/mobile) */}
            {!(desktop && studyLayout === 'stacked') && (
              <div className="flex h-11 shrink-0 items-center justify-between gap-1 border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-2">
                <div
                  role="tablist"
                  aria-label="Study companion tabs"
                  onKeyDown={handleStudyTabKeyDown}
                  className="flex min-w-0 flex-1 items-center gap-1"
                >
                  {STUDY_TABS.map((tab) => {
                    const activeTabItem = studyTab === tab.id;
                    const Icon =
                      tab.id === 'playlist'
                        ? ListVideo
                        : tab.id === 'docs'
                          ? FileSpreadsheet
                          : Sparkles;
                    const label =
                      tab.id === 'docs' && attachmentList.length > 0
                        ? `Docs (${attachmentList.length})`
                        : tab.label;
                    return (
                      <button
                        key={tab.id}
                        id={`study-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={activeTabItem}
                        aria-controls={`study-tabpanel-${tab.id}`}
                        tabIndex={activeTabItem ? 0 : -1}
                        onClick={() => setStudyTab(tab.id)}
                        className={cn(
                          'inline-flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]',
                          activeTabItem
                            ? 'bg-[var(--rc-surface)] text-[var(--rc-primary)] shadow-sm ring-1 ring-[var(--rc-border)]'
                            : 'text-[var(--rc-text-secondary)] hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]',
                        )}
                      >
                        <Icon size={13} className="shrink-0" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                {isSplitDesktop && (
                  <button
                    type="button"
                    aria-pressed={dockExpanded}
                    aria-label={dockExpanded ? 'Restore companion panel width' : 'Expand companion panel'}
                    title={dockExpanded ? 'Restore panel width' : 'Expand panel width'}
                    onClick={() => {
                      if (studyTab === 'docs' && activeStudyAttachment) {
                        setDocsMaximized(true);
                      } else {
                        setDockExpanded((prev) => !prev);
                      }
                    }}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--rc-text-secondary)] transition-colors hover:bg-[var(--rc-wash)] hover:text-[var(--rc-text)]"
                  >
                    {dockExpanded ? (
                      <Minimize2 size={14} aria-hidden="true" />
                    ) : (
                      <Maximize2 size={14} aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Panels container: permanently mounted so chat, doc, and playlist states persist across tab/layout/focus switches */}
            <div
              className={cn(
                desktop && studyLayout === 'stacked'
                  ? 'grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3'
                  : 'flex min-h-[26rem] flex-1 flex-col lg:min-h-0 lg:overflow-hidden',
              )}
            >
              {/* 1. Playlist Panel */}
              <div
                id="study-tabpanel-playlist"
                role={desktop && studyLayout === 'stacked' ? 'region' : 'tabpanel'}
                aria-label="Playlist panel"
                aria-labelledby={!(desktop && studyLayout === 'stacked') ? 'study-tab-playlist' : undefined}
                className={cn(
                  'min-h-0 flex-col overflow-hidden bg-[var(--rc-surface)]',
                  desktop && studyLayout === 'stacked'
                    ? 'flex h-[460px] rounded-xl border border-[var(--rc-border)] shadow-soft'
                    : studyTab === 'playlist'
                      ? 'flex flex-1'
                      : 'hidden',
                )}
              >
                {desktop && studyLayout === 'stacked' && (
                  <div className="flex shrink-0 items-center justify-between border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]">
                      <ListVideo size={14} className="text-[var(--rc-primary)]" aria-hidden="true" />
                      Playlist
                    </span>
                  </div>
                )}
                <div
                  ref={setStudyPlaylistSlot}
                  className="flex min-h-0 flex-1 flex-col overflow-hidden"
                />
              </div>

              {/* 2. Docs Panel (supports full-workspace Maximize overlay without unmounting!) */}
              <div
                id="study-tabpanel-docs"
                role={desktop && studyLayout === 'stacked' ? 'region' : 'tabpanel'}
                aria-label="Docs panel"
                aria-labelledby={!(desktop && studyLayout === 'stacked') ? 'study-tab-docs' : undefined}
                className={cn(
                  'min-h-0 flex-col overflow-hidden bg-[var(--rc-surface)]',
                  docsMaximized
                    ? 'fixed inset-2 z-50 flex rounded-2xl border border-[var(--rc-border)] shadow-elevated sm:inset-5'
                    : desktop && studyLayout === 'stacked'
                      ? 'flex h-[460px] rounded-xl border border-[var(--rc-border)] shadow-soft'
                      : studyTab === 'docs'
                        ? 'flex flex-1'
                        : 'hidden',
                )}
              >
                {desktop && studyLayout === 'stacked' && !docsMaximized && (
                  <div className="flex shrink-0 items-center justify-between border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]">
                      <FileSpreadsheet size={14} className="text-[var(--rc-primary)]" aria-hidden="true" />
                      Docs{attachmentList.length ? ` (${attachmentList.length})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachmentsOpen(true)}
                      className="rounded-md border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--rc-text)] hover:bg-[var(--rc-wash)]"
                    >
                      Manage
                    </button>
                  </div>
                )}

                {activeStudyAttachment ? (
                  <RoadmapAttachmentViewerPanel
                    embedded
                    showCloseButton={false}
                    attachment={activeStudyAttachment}
                    attachments={attachmentList}
                    getDownloadUrl={getDownloadUrl}
                    onSelect={setAttachment}
                    onClose={() => setDocsMaximized(false)}
                    onOpenYouTube={(url, videoTitle) => {
                      setDocsMaximized(false);
                      onOpenVideo(url, videoTitle);
                    }}
                    isMaximized={docsMaximized}
                    onToggleMaximize={() => setDocsMaximized((prev) => !prev)}
                    headerActions={
                      <button
                        type="button"
                        onClick={() => setAttachmentsOpen(true)}
                        className="inline-flex h-7 items-center rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2 text-[11px] font-medium text-[var(--rc-text)] transition hover:bg-[var(--rc-wash)]"
                      >
                        Manage
                      </button>
                    }
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-xs text-[var(--rc-text-secondary)]">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-primary)]">
                      <Paperclip className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-[var(--rc-text)]">No documents attached</p>
                      <p className="max-w-xs leading-relaxed">
                        Attach PDF notes or Excel tracking sheets to study alongside your videos.
                      </p>
                    </div>
                    {roadmap.isOwner && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setAttachmentsOpen(true)}
                      >
                        <Paperclip size={13} aria-hidden="true" /> Attach Document
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Zuno AI Panel */}
              <div
                id="study-tabpanel-ai"
                role={desktop && studyLayout === 'stacked' ? 'region' : 'tabpanel'}
                aria-label="Zuno AI panel"
                aria-labelledby={!(desktop && studyLayout === 'stacked') ? 'study-tab-ai' : undefined}
                className={cn(
                  'min-h-0 flex-col overflow-hidden bg-[var(--rc-surface)]',
                  desktop && studyLayout === 'stacked'
                    ? 'flex h-[460px] rounded-xl border border-[var(--rc-border)] shadow-soft'
                    : studyTab === 'ai'
                      ? 'flex flex-1'
                      : 'hidden',
                )}
              >
                {desktop && studyLayout === 'stacked' && (
                  <div className="flex shrink-0 items-center justify-between border-b border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] px-3 py-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--rc-text)]">
                      <Sparkles size={14} className="text-[var(--rc-primary)]" aria-hidden="true" />
                      Zuno AI
                    </span>
                  </div>
                )}
                <div
                  ref={setStudyAiSlot}
                  className="flex min-h-0 flex-1 flex-col overflow-hidden"
                />
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div
          className={cn('grid min-w-0 lg:min-h-0 lg:flex-1', surface)}
          style={
            desktop
              ? {
                  gridTemplateColumns: `${outlineOpen ? 'minmax(10rem, 17%)' : '2.75rem'} minmax(0, 1fr) ${resourcesOpen ? 'minmax(15.5rem, 27%)' : '2.75rem'}`,
                }
              : undefined
          }
        >
          {desktop && (
            <nav
              ref={outlineRef}
              aria-label="Roadmap outline"
              onKeyDown={navigateTopicButtons}
              className={cn('flex min-h-0 min-w-0 flex-col border-r', borders)}
            >
              <div
                className={cn(
                  'flex min-h-12 shrink-0 items-center justify-between gap-1 border-b px-1',
                  borders,
                  outlineOpen && 'pl-3',
                )}
              >
                {outlineOpen && <h2 className="text-sm font-bold">Outline</h2>}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={outlineOpen ? 'Collapse outline' : 'Expand outline'}
                  aria-expanded={outlineOpen}
                  onClick={() => setOutlineOpen(!outlineOpen)}
                >
                  {outlineOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                </Button>
              </div>
              {outlineOpen && (
                <>
                  <div className="p-2.5">{search('outline-search')}</div>
                  <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-2">
                    {visibleSections.length === 0 && (
                      <p role="status" className="px-1 text-sm text-[var(--rc-text-secondary)]">
                        No matching phases or topics.
                      </p>
                    )}
                    {visibleSections.map((section) => {
                      const open = Boolean(normalizedQuery) || (phaseOverrides[section.id] ?? true);
                      const full =
                        roadmap.sections.find((item) => item.id === section.id) ?? section;
                      const done = full.topics.filter(
                        (topic) => topic.status === 'COMPLETED',
                      ).length;
                      return (
                        <div key={section.id} className="rounded-lg border border-transparent">
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`outline-${section.id}`}
                            onClick={() => {
                              if (normalizedQuery) setQuery('');
                              setPhaseOverrides((previous) => ({
                                ...previous,
                                [section.id]: !open,
                              }));
                              if (!open && view === 'graph') setReveal({ phaseId: section.id });
                            }}
                            className="flex w-full items-start gap-1.5 rounded-lg px-1 py-2 text-left hover:bg-[var(--rc-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]"
                          >
                            <ChevronRight
                              size={14}
                              className={cn(
                                'mt-0.5 shrink-0 transition-transform',
                                open && 'rotate-90',
                              )}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block break-words text-xs font-bold leading-snug">
                                {section.title}
                              </span>
                              <span className="my-1 block text-[11px] text-[var(--rc-text-secondary)]">
                                {done}/{full.topics.length} complete
                              </span>
                              <Progress
                                className="h-1"
                                label={`${section.title} completion`}
                                value={full.topics.length ? (done / full.topics.length) * 100 : 0}
                              />
                            </span>
                          </button>
                          <ul
                            id={`outline-${section.id}`}
                            hidden={!open}
                            className="space-y-0.5 pt-0.5"
                          >
                            {section.topics.map((topic) => (
                              <li key={topic.id}>
                                <button
                                  type="button"
                                  data-topic-nav={topic.id}
                                  aria-current={topic.id === active?.id ? 'true' : undefined}
                                  aria-label={`${topic.title}, ${topicStateLabel(topic, model.currentId === topic.id, model.blocked.has(topic.id))}`}
                                  onClick={() => jumpToTopic(topic.id)}
                                  className={cn(
                                    'flex min-h-9 w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]',
                                    topic.id === active?.id
                                      ? 'bg-[var(--rc-wash)] font-semibold text-[var(--rc-primary)]'
                                      : 'hover:bg-[var(--rc-wash)]',
                                  )}
                                >
                                  <WorkspaceStatus
                                    topic={topic}
                                    current={model.currentId === topic.id}
                                    locked={model.blocked.has(topic.id)}
                                  />
                                  <span className="min-w-0 break-words">{topic.title}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </nav>
          )}

          <section
            aria-label="Roadmap workspace"
            onKeyDown={navigateTopicButtons}
            className="flex min-h-0 min-w-0 flex-col"
          >
            {!roadmap.sections.length ? (
              emptyState
            ) : desktop && view === 'graph' ? (
              <WorkspaceGraph
                sections={roadmap.sections}
                selectedId={active?.id}
                currentId={model.currentId}
                blocked={model.blocked}
                onSelect={selectTopic}
                reveal={reveal}
              />
            ) : (
              <div
                ref={timelineRef}
                className="min-h-0 min-w-0 space-y-4 p-3 sm:p-4 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
              >
                {!desktop && search('timeline-search')}
                {visibleSections.length === 0 && (
                  <p role="status" className="text-sm text-[var(--rc-text-secondary)]">
                    No matching phases or topics.
                  </p>
                )}
                {visibleSections.map((section) => (
                  <section
                    key={section.id}
                    className="min-w-0 border-l-2 border-[var(--rc-border)] pl-3"
                  >
                    <h2 className="break-words text-base font-bold">{section.title}</h2>
                    {section.phaseLabel && (
                      <p className="break-words text-xs text-[var(--rc-text-secondary)]">
                        {section.phaseLabel}
                      </p>
                    )}
                    <div className="mt-2 space-y-2">
                      {section.topics.length === 0 && (
                        <p className="text-sm text-[var(--rc-text-secondary)]">
                          No topics in this phase yet.
                        </p>
                      )}
                      {section.topics.map((topic) => {
                        const expanded = expandedId === topic.id;
                        const status = topicStateLabel(
                          topic,
                          model.currentId === topic.id,
                          model.blocked.has(topic.id),
                        );
                        return (
                          <div
                            key={topic.id}
                            className={cn(
                              'rounded-xl border',
                              expanded
                                ? 'border-[var(--rc-primary)] bg-[var(--rc-wash)]'
                                : topic.id === active?.id
                                  ? 'border-[var(--rc-primary)]'
                                  : borders,
                            )}
                          >
                            <button
                              type="button"
                              data-topic-nav={topic.id}
                              aria-expanded={expanded}
                              aria-current={topic.id === active?.id ? 'true' : undefined}
                              aria-controls={`timeline-${topic.id}`}
                              onClick={() => setExpandedId(expanded ? undefined : topic.id)}
                              className="flex min-h-14 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]"
                            >
                              <WorkspaceStatus
                                topic={topic}
                                current={model.currentId === topic.id}
                                locked={model.blocked.has(topic.id)}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block break-words text-sm font-semibold">
                                  {topic.title}
                                </span>
                                <span className="block text-xs text-[var(--rc-text-secondary)]">
                                  {status} · {formatMinutes(topic.estimatedMinutes)}
                                </span>
                              </span>
                              <ChevronDown
                                size={16}
                                className={cn(
                                  'shrink-0 text-[var(--rc-text-secondary)] transition-transform',
                                  expanded && 'rotate-180',
                                )}
                                aria-hidden="true"
                              />
                            </button>
                            <div
                              id={`timeline-${topic.id}`}
                              hidden={!expanded}
                              className="space-y-2 px-3 pb-3"
                            >
                              {topic.description && (
                                <p className="break-words text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                                  {topic.description}
                                </p>
                              )}
                              <Button
                                variant="outline"
                                className="w-full"
                                onClick={() => selectTopic(topic.id)}
                              >
                                <BookOpen size={15} /> Open topic resources
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </section>

          {desktop && (
            <aside
              aria-label="Resource panel"
              className={cn('flex min-h-0 min-w-0 flex-col border-l', borders)}
            >
              <div
                className={cn(
                  'flex min-h-12 shrink-0 items-center justify-between gap-1 border-b px-1',
                  borders,
                  resourcesOpen && 'pl-3',
                )}
              >
                {resourcesOpen && <h2 className="text-sm font-bold">Resources</h2>}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-expanded={resourcesOpen}
                  aria-label={resourcesOpen ? 'Collapse resources' : 'Expand resources'}
                  onClick={() => setResourcesOpen(!resourcesOpen)}
                >
                  {resourcesOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
                </Button>
              </div>
              {resourcesOpen && (
                <div
                  key={`${panel}:${active?.id ?? ''}`}
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
                >
                  <div className={cn('space-y-1 border-b px-3 py-3', borders)}>
                    {panel === 'topic' && activeSection && (
                      <p className="break-words text-xs font-medium text-[var(--rc-primary)]">
                        {activeSection.title}
                      </p>
                    )}
                    <h3
                      aria-live="polite"
                      className="break-words font-display text-base font-bold leading-snug"
                    >
                      {panelTitle}
                    </h3>
                    {panel !== 'topic' && (
                      <Button size="sm" variant="ghost" onClick={() => setPanel('topic')}>
                        <ArrowLeft size={14} /> Back to topic
                      </Button>
                    )}
                  </div>
                  <div className="min-w-0 p-3">{resources}</div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {!desktop && (
        <Dialog
          open={mobileResourcesOpen}
          title={panelTitle}
          description={panel === 'topic' ? activeSection?.title : undefined}
          maxWidth="max-w-none"
          fullHeight
          onClose={() => setMobileResourcesOpen(false)}
        >
          {resources}
        </Dialog>
      )}
      <RoadmapAttachmentsModal
        open={attachmentsOpen}
        onClose={() => setAttachmentsOpen(false)}
        roadmapId={roadmap.id}
        roadmapTitle={roadmap.title}
        isOwner={roadmap.isOwner}
        initialAttachments={attachmentList}
        onAttachmentsChange={setAttachmentList}
        onOpenFile={(file) => {
          setAttachmentsOpen(false);
          setAttachment(file);
          if (view === 'study') {
            setFocusMode(false);
            setStudyTab('docs');
          } else {
            openPanel('attachment');
          }
        }}
      />
    </div>
  );
}
