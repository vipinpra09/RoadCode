import type { RoadmapAttachmentItem } from '@roadcode/shared';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock3,
  GitFork,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Play,
  Search,
  Youtube,
} from 'lucide-react';
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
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

type WorkspaceView = 'graph' | 'timeline' | 'classic';
type Panel = 'topic' | 'youtube' | 'attachment';
const desktopQuery = '(min-width: 1024px)';
const borders = 'border-slate-200 dark:border-slate-800';
const surface = 'bg-white dark:bg-[#0B1220]';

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
  const [view, setView] = useState<WorkspaceView>('graph');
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
  const [attachment, setAttachment] = useState<RoadmapAttachmentItem>();
  const [externalVideo, setExternalVideo] = useState<YouTubeExternalSelection | null>(null);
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
  const youtubeResources = useMemo(
    () => [
      ...(roadmap.resources ?? []),
      ...Array.from(model.byId.values()).flatMap((topic) => topic.resources ?? []),
    ],
    [model.byId, roadmap.resources],
  );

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

  const changeView = (next: WorkspaceView) => {
    setView(next);
    if (next === 'graph' && active) setReveal({ topicId: active.id });
    if (next === 'timeline' && active) setExpandedId(active.id);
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
    openPanel('youtube');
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
      <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-slate-600 dark:text-slate-300">
        <BookOpen size={22} aria-hidden="true" />
        Select a topic to see its study materials.
      </div>
    );

  const search = (id: string) => (
    <div className="relative min-w-0 flex-1">
      <Search
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-3.5 text-slate-500 dark:text-slate-400"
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
        'min-w-0 text-slate-900 dark:text-slate-100',
        view !== 'classic' && 'lg:flex lg:h-[max(42rem,calc(100dvh-4rem))] lg:flex-col',
      )}
    >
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
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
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
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-1.5">
              <Progress
                value={roadmap.progress.percentage}
                label="Roadmap completion"
                className="h-1.5 w-12 sm:w-16"
              />
              <span className="font-bold tabular-nums text-slate-900 dark:text-white">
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
                className="flex flex-wrap items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800"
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
              </div>
            )}
            <Button
              variant="primary"
              className="h-11 px-3 text-xs"
              disabled={!active}
              onClick={() => {
                const next = model.currentId ?? active?.id;
                if (next) jumpToTopic(next);
              }}
            >
              <Play size={14} aria-hidden="true" />{' '}
              {model.currentId ? 'Resume Learning' : 'Review Roadmap'}
            </Button>
          </div>
        </div>
      </header>

      {notice && <div className="shrink-0 px-3 pt-3 sm:px-5">{notice}</div>}

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-[#0B101B] sm:px-5">
        <Button
          size="sm"
          variant="ghost"
          className="h-11 lg:h-8"
          onClick={() => {
            if (view === 'classic') setView('graph');
            openPanel('youtube');
          }}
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

      {view === 'classic' ? (
        <div className="min-w-0 p-3 sm:p-5">{classic}</div>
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
                      <p role="status" className="px-1 text-sm text-slate-600 dark:text-slate-300">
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
                            className="flex w-full items-start gap-1.5 rounded-lg px-1 py-2 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:hover:bg-slate-800"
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
                              <span className="my-1 block text-[11px] text-slate-600 dark:text-slate-400">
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
                                    'flex min-h-9 w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600',
                                    topic.id === active?.id
                                      ? 'bg-blue-50 font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-100'
                                      : 'hover:bg-slate-100 dark:hover:bg-slate-800',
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
                  <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
                    No matching phases or topics.
                  </p>
                )}
                {visibleSections.map((section) => (
                  <section
                    key={section.id}
                    className="min-w-0 border-l-2 border-blue-200 pl-3 dark:border-blue-800"
                  >
                    <h2 className="break-words text-base font-bold">{section.title}</h2>
                    {section.phaseLabel && (
                      <p className="break-words text-xs text-slate-600 dark:text-slate-400">
                        {section.phaseLabel}
                      </p>
                    )}
                    <div className="mt-2 space-y-2">
                      {section.topics.length === 0 && (
                        <p className="text-sm text-slate-600 dark:text-slate-400">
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
                                ? 'border-blue-400 bg-blue-50/70 dark:border-blue-700 dark:bg-blue-950/30'
                                : topic.id === active?.id
                                  ? 'border-blue-300 dark:border-blue-800'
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
                              className="flex min-h-14 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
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
                                <span className="block text-xs text-slate-600 dark:text-slate-300">
                                  {status} · {formatMinutes(topic.estimatedMinutes)}
                                </span>
                              </span>
                              <ChevronDown
                                size={16}
                                className={cn(
                                  'shrink-0 text-slate-500 transition-transform',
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
                                <p className="break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">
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
                      <p className="break-words text-xs font-medium text-blue-700 dark:text-blue-300">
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
          openPanel('attachment');
        }}
      />
    </div>
  );
}
