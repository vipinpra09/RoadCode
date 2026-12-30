import { useQuery } from '@tanstack/react-query';
import { publicContentQueryOptions } from '../../lib/queryClient';
import type { RoadmapAttachmentItem } from '@roadcode/shared';
import { ArrowUpRight, Clock3, Paperclip, Play } from 'lucide-react';
import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { cn, DIFFICULTY_LABELS, formatMinutes, getSafeUrl } from '../../lib/utils';
import { parseYouTubeUrl } from '../../lib/youtube';
import type { RoadmapFull } from '../../pages/RoadmapDetailPage';
import { Button, buttonVariants } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Skeleton } from '../ui/skeleton';
import { publicRoadmapPath } from './DiscoveryRoadmapCard';
import { RoadmapAttachmentViewerPanel } from './RoadmapAttachmentViewerPanel';
import type { RoadmapListItem } from './RoadmapCard';
import { RoadmapMiniDiagram } from './RoadmapMiniDiagram';
import type { YouTubeExternalSelection } from './YouTubeLearningSection';

const VideoPlayer = lazy(() =>
  import('./YouTubeLearningSection').then((module) => ({ default: module.YouTubeLearningSection })),
);

export function DiscoveryRoadmapPreview({
  item,
  onClose,
  onStart,
  cloning,
}: {
  item: RoadmapListItem;
  onClose: () => void;
  onStart: () => void;
  cloning: boolean;
}) {
  const playerRegion = useRef<HTMLHeadingElement>(null);
  const [video, setVideo] = useState<YouTubeExternalSelection>();
  const [showVideoTools, setShowVideoTools] = useState(false);
  const [attachment, setAttachment] = useState<RoadmapAttachmentItem>();
  const preview = useQuery({
    ...publicContentQueryOptions,
    queryKey: ['roadmap', 'public-preview', item.id],
    queryFn: ({ signal }) => apiRequest<RoadmapFull>(`/roadmaps/public/${item.id}`, { signal }),
  });
  const roadmap = preview.data;
  const downloadUrl = useCallback(
    (file: RoadmapAttachmentItem, inline?: boolean) =>
      getSafeUrl(file.fileUrl) ??
      `/api/v1/roadmaps/public/${item.id}/attachments/${file.id}/download${inline ? '?inline=1' : ''}`,
    [item.id],
  );
  const resources = [
    ...new Map(
      [
        ...(roadmap?.resources ?? []),
        ...(roadmap?.sections.flatMap((phase) =>
          phase.topics.flatMap((topic) => topic.resources ?? []),
        ) ?? []),
        ...(roadmap?.graphData?.nodes.flatMap((node) =>
          node.url
            ? [
                {
                  id: node.id,
                  title: node.title,
                  url: node.url,
                  description: '',
                  type: 'OTHER',
                  verified: false,
                },
              ]
            : [],
        ) ?? []),
      ].map((resource) => [resource.url || resource.id, resource]),
    ).values(),
  ];
  const openVideo = (url: string, title?: string) => {
    setVideo({ url, title, nonce: Date.now() });
    playerRegion.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <Dialog
      open
      sidePanel
      maxWidth="max-w-none sm:max-w-[38rem]"
      title={roadmap?.title ?? item.title}
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="sticky -top-4 z-10 flex flex-wrap gap-2 border-b border-[var(--rc-border)] bg-[var(--rc-surface)] py-2 sm:-top-6">
          <Button className="min-h-11" loading={cloning} onClick={onStart}>
            Start Learning
          </Button>
          <Link
            className={cn(buttonVariants({ variant: 'outline' }), 'min-h-11')}
            to={publicRoadmapPath(item.id)}
          >
            Open public roadmap <ArrowUpRight size={16} />
          </Link>
        </div>
        {preview.isPending ? (
          <div role="status" aria-label="Loading roadmap preview" className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : preview.isError ? (
          <div
            role="alert"
            className="space-y-2 rounded-xl border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] p-4 text-[var(--rc-danger-text)]"
          >
            <p className="text-sm font-semibold">Could not load roadmap preview</p>
            <p className="text-sm">{preview.error.message}</p>
            <Button variant="outline" onClick={() => preview.refetch()}>
              Retry preview
            </Button>
          </div>
        ) : (
          roadmap && (
            <>
              <section className="space-y-2">
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-[var(--rc-primary)]">
                  <span>{roadmap.category}</span>
                  <span>{DIFFICULTY_LABELS[roadmap.difficulty] ?? roadmap.difficulty}</span>
                  <span>
                    {roadmap.sections.length} phases · {roadmap.progress.totalTopics} topics
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--rc-text-secondary)]">
                  {roadmap.description}
                </p>
                {roadmap.progress.totalEstimatedMinutes > 0 && (
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <Clock3 size={16} /> {formatMinutes(roadmap.progress.totalEstimatedMinutes)}{' '}
                    estimated study time
                  </p>
                )}
              </section>
              <section className="space-y-2">
                <h3 className="font-display font-bold">Visual roadmap</h3>
                {roadmap.sections.length ? (
                  <RoadmapMiniDiagram
                    sections={roadmap.sections}
                    totalTopics={roadmap.progress.totalTopics}
                  />
                ) : (
                  <p className="text-sm">No phases have been published yet.</p>
                )}
              </section>
              {roadmap.sections.length > 0 && (
                <section className="space-y-2">
                  <h3 className="font-display font-bold">Phase outline</h3>
                  {roadmap.sections.map((phase) => (
                    <details
                      key={phase.id}
                      className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)]"
                    >
                      <summary className="min-h-11 cursor-pointer break-words rounded-xl px-3 py-2.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--rc-primary)]">
                        {phase.title}{' '}
                        <span className="text-xs font-normal text-[var(--rc-text-secondary)]">
                          · {phase.topics.length} topics
                        </span>
                      </summary>
                      {phase.description && (
                        <p className="break-words px-3 text-sm text-[var(--rc-text-secondary)]">
                          {phase.description}
                        </p>
                      )}
                      {phase.topics.length > 0 && (
                        <ul className="list-disc break-words py-2 pl-8 pr-3 text-sm">
                          {phase.topics.map((topic) => (
                            <li key={topic.id}>{topic.title}</li>
                          ))}
                        </ul>
                      )}
                    </details>
                  ))}
                </section>
              )}
              <section className="space-y-2">
                <h3 ref={playerRegion} className="scroll-mt-20 font-display font-bold">
                  Learning resources
                </h3>
                {video || showVideoTools ? (
                  <Suspense fallback={<Skeleton className="h-32 w-full" />}>
                    <VideoPlayer
                      compact
                      inResourcePanel
                      showVideoTools={showVideoTools}
                      enableAiChat={false}
                      trackStudyTime={false}
                      roadmapId={item.id}
                      roadmapTitle={roadmap.title}
                      resources={resources}
                      externalSelection={video}
                      onClosePreview={() => setVideo(undefined)}
                    />
                  </Suspense>
                ) : null}
                {resources.length === 0 && !roadmap.attachments?.length && (
                  <p className="text-sm text-[var(--rc-text-secondary)]">
                    No learning resources have been published yet.
                  </p>
                )}
                <ul className="divide-y divide-[var(--rc-border)]">
                  {resources.map((resource) => {
                    const href = getSafeUrl(resource.url);
                    return (
                      <li
                        key={resource.url || resource.id}
                        className="flex min-h-11 items-center gap-2 py-1.5 text-sm"
                      >
                        <div className="min-w-0 flex-1 break-words">
                          <p className="font-medium">{resource.title}</p>
                          {resource.description && (
                            <p className="text-xs text-[var(--rc-text-secondary)]">
                              {resource.description}
                            </p>
                          )}
                        </div>
                        {href &&
                          (parseYouTubeUrl(href) ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="min-h-11"
                              aria-label={`Play ${resource.title}`}
                              onClick={() => openVideo(href, resource.title)}
                            >
                              <Play size={14} /> Play
                            </Button>
                          ) : (
                            <a
                              aria-label={`Open ${resource.title}`}
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              className={cn(
                                buttonVariants({ variant: 'ghost', size: 'icon' }),
                                'size-11 shrink-0',
                              )}
                            >
                              <ArrowUpRight size={16} />
                            </a>
                          ))}
                      </li>
                    );
                  })}
                </ul>
                {roadmap.attachments?.map((file) => (
                  <Button
                    key={file.id}
                    variant="outline"
                    className="h-auto min-h-11 max-w-full whitespace-normal text-left"
                    onClick={() => setAttachment(file)}
                  >
                    <Paperclip size={15} className="shrink-0" />
                    <span className="min-w-0 break-words">{file.fileName}</span>
                  </Button>
                ))}
                {attachment && (
                  <RoadmapAttachmentViewerPanel
                    attachment={attachment}
                    attachments={roadmap.attachments ?? []}
                    getDownloadUrl={downloadUrl}
                    onSelect={setAttachment}
                    onClose={() => setAttachment(undefined)}
                    onOpenYouTube={openVideo}
                  />
                )}
                <Button
                  variant="ghost"
                  aria-expanded={showVideoTools}
                  onClick={() => setShowVideoTools(!showVideoTools)}
                >
                  YouTube search and links
                </Button>
              </section>
            </>
          )
        )}
      </div>
    </Dialog>
  );
}
